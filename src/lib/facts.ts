/**
 * The fact base behind the Rules page: statements about the degree, course
 * registration and the calendar, each with the public page it was read from
 * and a verbatim quote. One readOn date covers the whole file. Stored in
 * src/data/facts.json.
 *
 * Statements from pages the tooling could read were written from the quoted
 * source and then re-read against it by a second, independent pass. Statements
 * from pages read in the author's browser had every quote checked word for word
 * against the saved page text. A page never states a rule in its own words: it
 * shows a fact from this file, by id.
 */

export interface Source {
  url: string;
  /** Where on the page or in the PDF the quote sits. */
  locator: string;
  /** Verbatim text from the source. */
  quote: string;
}

export const SECTIONS = {
  structure: 'Degree structure',
  electives: 'Electives and study load',
  capstone: 'Capstone and Industry Readiness',
  coursereg: 'Course registration',
  'calendar-policy': 'Calendar, grades and fees',
  'schedule-vs-nusmods': 'SoC schedule compared with NUSMods',
  data: 'Where the data comes from',
} as const;

export type SectionKey = keyof typeof SECTIONS;

export interface Fact {
  id: string;
  section: SectionKey;
  /** Short heading. */
  topic: string;
  statement: string;
  /** True when the fact changes what a student may register for, or when, this semester. */
  core: boolean;
  /** "sources-conflict" when public sources disagree; the statement then gives both sides. */
  status: 'sourced' | 'sources-conflict';
  /** Scope limits and known tensions. Empty when there are none. */
  caveat: string;
  sources: Source[];
  /** Ids of related facts, such as the other side of a tension. */
  seeAlso: string[];
}

export interface CourseNote {
  id: string;
  code: string;
  note: string;
  sources: Source[];
}

export interface OpenQuestion {
  section: SectionKey;
  question: string;
  why: string;
  /** The public page to read or the office to ask. */
  where: string;
  related: string[];
}

export interface FactFile {
  /** ISO date every source was read and re-read. */
  readOn: string;
  facts: Fact[];
  courseNotes: CourseNote[];
  openQuestions: OpenQuestion[];
}

export function factsBySection(file: FactFile): Map<SectionKey, Fact[]> {
  const out = new Map<SectionKey, Fact[]>();
  for (const key of Object.keys(SECTIONS) as SectionKey[]) out.set(key, []);
  for (const f of file.facts) out.get(f.section)?.push(f);
  // Core facts first, in file order within each group.
  for (const list of out.values()) list.sort((a, b) => Number(b.core) - Number(a.core));
  return out;
}

export function notesFor(file: FactFile, code: string): CourseNote[] {
  return file.courseNotes.filter((n) => n.code === code);
}

/**
 * Courses whose exam date has a row of its own in the fact file, by course
 * code. The planner and the course card show that row beside the exam. The
 * exam check itself uses the NUSMods date only.
 */
export const EXAM_DATE_FACTS: ReadonlyMap<string, string> = new Map([['IT5002', 'sched-it5002-exam-date']]);

/** The exam-date fact ids for some course codes, in the order given, each once. */
export function examFactIds(codes: readonly string[]): string[] {
  const ids = codes.map((code) => EXAM_DATE_FACTS.get(code)).filter((id): id is string => id !== undefined);
  return [...new Set(ids)];
}

/** A host name for display beside a source link, such as "comp.nus.edu.sg". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * The words of a source link: the host and the last part of the path, so
 * three links to one site still say which page each opens. For example
 * "comp.nus.edu.sg/…/MComp-Gen-Track-Annex-A_Oct2026.pdf" or
 * "comp.nus.edu.sg/contactus". A folder named for a year stays too, so two
 * years of one file do not read the same: "api.nusmods.com/…/2027-2028/moduleList.json".
 * Empty when the URL cannot be read.
 */
export function sourceLabel(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const host = parsed.hostname.replace(/^www\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length === 0) return host;
  const keep = /\d{4}/.test(parts[parts.length - 2] ?? '') ? 2 : 1;
  const tail = parts
    .slice(-keep)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        // A badly encoded segment is shown as written.
        return segment;
      }
    })
    .join('/');
  return parts.length === keep ? `${host}/${tail}` : `${host}/…/${tail}`;
}

const NUSMODS_HOSTS = new Set(['nusmods.com', 'api.nusmods.com']);

/**
 * True when every source of a row is NUSMods: its site, its API, or its code
 * on GitHub. Such a row reports what NUSMods shows, not what NUS has published,
 * and the page says so beside it.
 */
export function onlyFromNusmods(sources: readonly Source[]): boolean {
  if (sources.length === 0) return false;
  return sources.every((s) => {
    try {
      const url = new URL(s.url);
      const host = url.hostname.replace(/^www\./, '');
      if (NUSMODS_HOSTS.has(host)) return true;
      return (
        (host === 'github.com' || host === 'raw.githubusercontent.com') &&
        url.pathname.toLowerCase().startsWith('/nusmodifications/')
      );
    } catch {
      return false;
    }
  });
}
