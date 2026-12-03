/**
 * Builds public/data/catalogue.json from the public NUSMods API.
 *
 *   npm run data                         fetch live, write public/data/catalogue.json
 *   npm run data -- --cache <dir>        keep raw records in <dir> and reuse them (the course list is always re-fetched)
 *   npm run data -- --out <file>         write somewhere else
 *   npm run data -- --offline            never touch the network (needs a complete --cache)
 *   npm run data -- --allow-shrink       accept a catalogue much smaller than the one being replaced
 *
 * The script refuses to write a partial file. One failed fetch, one record
 * with an unexpected shape, a missing core course, or a catalogue that shrank
 * sharply against the file it would replace stops the script, so the deploy
 * ships the snapshot committed with the code instead of showing wrong times.
 * That fallback can be older than the snapshot published the day before.
 *
 * The "generatedAt" stamp is the age of the OLDEST record used, not the time
 * the script ran, so a reused cache can never be passed off as fresh data.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { groupOf, normalizeModule } from '../src/lib/normalize';
import type { Catalogue, Course } from '../src/lib/types';

const ACAD_YEAR = '2026-2027';
const API = `https://api.nusmods.com/v2/${ACAD_YEAR}`;
/** Named in the programme's own documents but absent from the NUSMods list for this year. */
const ALWAYS_TRY = ['IT5010', 'IT5100C'];
/** The programme cannot be planned without these. Their absence means the course list is broken. */
const REQUIRED = [
  'IT5001',
  'IT5002',
  'IT5003',
  'IT5004',
  'IT5005',
  'IT5006',
  'IT5007',
  'IT5008',
  'IT5009',
  'IT5100A',
  'IT5100B',
  'IT5100D',
  'IT5100E',
  'IT5100F',
];
const MIN_EXPECTED_COURSES = 100;
/** A new catalogue must keep at least this share of the old one's courses, Semester 2 courses and lessons. */
const MIN_SHARE_OF_PREVIOUS = 0.9;
const CONCURRENCY = 6;

interface Args {
  cache: string | null;
  out: string;
  offline: boolean;
  allowShrink: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { cache: null, out: 'public/data/catalogue.json', offline: false, allowShrink: false };
  const value = (flag: string, i: number): string => {
    const v = argv[i];
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--cache') args.cache = value(a, (i += 1));
    else if (a === '--out') args.out = value(a, (i += 1));
    else if (a === '--offline') args.offline = true;
    else if (a === '--allow-shrink') args.allowShrink = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (args.offline && !args.cache) throw new Error('--offline needs --cache <dir>');
  return args;
}

async function fetchJson(url: string, attempts = 3): Promise<unknown | null> {
  let lastError: unknown = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as unknown;
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 500 * (i + 1)));
    }
  }
  throw new Error(`Could not fetch ${url}: ${String(lastError)}`);
}

/** Oldest moment any record used in this build was fetched. */
let oldestFetch = Date.now();

/**
 * Loads one record. A cached file holding JSON null means "NUSMods answered
 * 404 for this code", which is different from a file that was never fetched.
 */
async function load(name: string, args: Args): Promise<unknown | null> {
  const file = args.cache ? path.join(args.cache, `${name}.json`) : null;
  const isList = name === 'moduleList';
  // The course list decides what gets fetched, so it is never served from an old cache while online.
  const mayUseCache = file !== null && existsSync(file) && (args.offline || !isList);
  if (file && mayUseCache) {
    oldestFetch = Math.min(oldestFetch, (await stat(file)).mtimeMs);
    return JSON.parse(await readFile(file, 'utf8')) as unknown;
  }
  if (args.offline) throw new Error(`${name} is not in the cache, and --offline forbids fetching it`);
  const data = await fetchJson(isList ? `${API}/moduleList.json` : `${API}/modules/${name}.json`);
  if (file) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data));
  }
  return data;
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

interface Size {
  courses: number;
  semester2: number;
  lessons: number;
}

function sizeOf(courses: Course[]): Size {
  return {
    courses: courses.length,
    semester2: courses.filter((c) => c.offerings.some((o) => o.semester === 2)).length,
    lessons: courses.reduce((n, c) => n + c.offerings.reduce((m, o) => m + o.lessons.length, 0), 0),
  };
}

async function previousSize(file: string): Promise<Size | null> {
  if (!existsSync(file)) return null;
  try {
    const old = JSON.parse(await readFile(file, 'utf8')) as Partial<Catalogue>;
    return Array.isArray(old.courses) ? sizeOf(old.courses) : null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const list = await load('moduleList', args);
  if (!Array.isArray(list)) throw new Error('moduleList.json is missing or not a list');

  const listed = list
    .map((m) => (typeof m === 'object' && m !== null ? (m as { moduleCode?: unknown }).moduleCode : null))
    .filter((code): code is string => typeof code === 'string' && groupOf(code) !== null);
  const absent = REQUIRED.filter((code) => !listed.includes(code));
  if (absent.length) throw new Error(`The NUSMods course list is missing ${absent.join(', ')}. Not writing.`);
  const codes = [...new Set([...listed, ...ALWAYS_TRY])].sort();

  const courses: Course[] = [];
  const missing: string[] = [];
  await inBatches(codes, CONCURRENCY, async (code) => {
    const raw = await load(code, args);
    if (raw === null) {
      if (listed.includes(code)) throw new Error(`${code} is in moduleList but NUSMods has no record for it`);
      missing.push(code);
      return;
    }
    const course = normalizeModule(raw);
    if (course.code !== code) throw new Error(`Asked for ${code} but the record is for ${course.code}`);
    courses.push(course);
  });
  courses.sort((a, b) => a.code.localeCompare(b.code));

  const now = sizeOf(courses);
  if (now.courses < MIN_EXPECTED_COURSES) {
    throw new Error(`Only ${now.courses} courses built; expected at least ${MIN_EXPECTED_COURSES}. Not writing.`);
  }
  const before = await previousSize(args.out);
  if (before && !args.allowShrink) {
    for (const key of ['courses', 'semester2', 'lessons'] as const) {
      if (now[key] < before[key] * MIN_SHARE_OF_PREVIOUS) {
        throw new Error(
          `${key} fell from ${before[key]} to ${now[key]} against ${args.out}. ` +
            'Not writing. Check NUSMods, then rerun with --allow-shrink if the drop is real.',
        );
      }
    }
  }

  const catalogue: Catalogue = {
    acadYear: ACAD_YEAR.replace('-', '/'),
    generatedAt: new Date(oldestFetch).toISOString(),
    source: `${API}/modules/<code>.json`,
    courses,
  };
  await mkdir(path.dirname(args.out), { recursive: true });
  await writeFile(args.out, `${JSON.stringify(catalogue)}\n`);

  console.log(
    `${now.courses} courses written to ${args.out} (${now.semester2} offered in Semester 2, ${now.lessons} lessons), ` +
      `data as of ${catalogue.generatedAt}.` +
      (missing.length ? ` No NUSMods record: ${missing.join(', ')}.` : ''),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
