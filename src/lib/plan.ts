import { DAYS } from './types';
import type { BusyBlock, Day } from './types';

/**
 * A plan is the student's working selection. It lives in the page URL (so a
 * plan can be shared as a link) and in localStorage (so it survives a reload).
 * Nothing is sent to a server. Everything read back from a URL is treated as
 * untrusted text and validated field by field. The list of courses marked as
 * taken (at the end of this file) is stored beside the plan but never put in
 * a link.
 */

export interface Plan {
  courses: string[];
  /** `${code}|${lessonType}` to a class number the student chose by hand. */
  pinned: Record<string, string>;
  /** `${code}|${lessonType}` keys left out of the clash check. */
  skip: string[];
  blocks: BusyBlock[];
}

export const EMPTY_PLAN: Plan = { courses: [], pinned: {}, skip: [], blocks: [] };

/** The most courses a plan keeps. The store refuses one more, and a link with more keeps the first ones. */
export const MAX_COURSES = 12;
/** The most busy blocks a plan keeps. */
export const MAX_BLOCKS = 8;
/** The longest label a busy block keeps, in characters. */
export const MAX_LABEL = 40;
/** Pins and skips kept from one link. A real course has at most a handful of lesson types. */
const MAX_KEYS = MAX_COURSES * 8;
const CODE = /^[A-Z]{2,3}\d{4}[A-Z]?$/;
const LESSON_TYPE = /^[A-Za-z][A-Za-z -]{0,39}$/;
const CLASS_NO = /^[A-Za-z0-9]{1,8}$/;

function halfHours(fromMinutes: number, toMinutes: number): string[] {
  const out: string[] = [];
  for (let t = fromMinutes; t <= toMinutes; t += 30) {
    const h = Math.floor(t / 60);
    const m = t % 60;
    out.push(`${h < 10 ? '0' : ''}${h}${m === 0 ? '00' : m}`);
  }
  return out;
}

/*
 * What the Planner form can make a busy block from, in one place: the form
 * offers exactly these, and decodePlan drops a block from a link or from
 * storage that falls outside them, so the week view never draws one the form
 * could not have made.
 */

/** Monday to Saturday. */
export const BLOCK_DAYS: readonly Day[] = DAYS.slice(0, 6);
/** 0800 to 2200 in 30-minute steps. A block starts at any but the last and ends at any but the first. */
export const BLOCK_TIMES: readonly string[] = halfHours(8 * 60, 22 * 60);
export const START_TIMES: readonly string[] = BLOCK_TIMES.slice(0, -1);
export const END_TIMES: readonly string[] = BLOCK_TIMES.slice(1);

/** True when the Planner form could have made a block on this day with these times. */
export function blockTimesAllowed(day: string, startTime: string, endTime: string): boolean {
  return (
    (BLOCK_DAYS as readonly string[]).includes(day) &&
    START_TIMES.includes(startTime) &&
    END_TIMES.includes(endTime) &&
    endTime > startTime
  );
}

/** "1-6,8" becomes [1,2,3,4,5,6,8]. Values outside 1 to 13 are dropped. */
export function parseWeeks(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(',')) {
    const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part.trim());
    if (!m) continue;
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    for (let w = from; w <= to; w += 1) if (w >= 1 && w <= 13) out.add(w);
  }
  return [...out].sort((a, b) => a - b);
}

/** [1,2,3,4,5,6,8] becomes "1-6,8". */
export function formatWeeks(weeks: readonly number[]): string {
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1;
    parts.push(j === i ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(',');
}

/**
 * Makes a label from a link safe and stable: whitespace collapsed, control and
 * invisible formatting characters (including the ones that reorder text) and
 * broken surrogates removed, at most MAX_LABEL characters, no space at either
 * end. Cleaning a cleaned label changes nothing.
 */
export function cleanLabel(text: string): string {
  const kept = Array.from(text).filter((ch) => /\s/u.test(ch) || !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/u.test(ch));
  const tidy = kept.join('').replace(/\s+/gu, ' ').trim();
  return Array.from(tidy).slice(0, MAX_LABEL).join('').trim();
}

function lessonKey(code: string, lessonType: string): string | null {
  return CODE.test(code) && LESSON_TYPE.test(lessonType) ? `${code}|${lessonType}` : null;
}

export function encodePlan(plan: Plan): string {
  const q = new URLSearchParams();
  if (plan.courses.length) q.set('c', plan.courses.join(','));
  for (const [key, classNo] of Object.entries(plan.pinned).sort(([a], [b]) => a.localeCompare(b))) {
    q.append('p', `${key}|${classNo}`);
  }
  for (const key of [...plan.skip].sort()) q.append('s', key);
  for (const b of plan.blocks) {
    q.append('b', [b.day, b.startTime, b.endTime, formatWeeks(b.weeks), b.label].join('|'));
  }
  return q.toString();
}

export function decodePlan(query: string): Plan {
  const q = new URLSearchParams(query);
  const courses: string[] = [];
  for (const code of (q.get('c') ?? '').split(',')) {
    const c = code.trim().toUpperCase();
    if (CODE.test(c) && !courses.includes(c) && courses.length < MAX_COURSES) courses.push(c);
  }

  // Pins and skips are capped and deduplicated through a Map and a Set, so a
  // hostile link with a hundred thousand entries costs a few milliseconds.
  const inPlan = new Set(courses);
  const pins = new Map<string, string>();
  for (const raw of q.getAll('p')) {
    const [code = '', lessonType = '', classNo = ''] = raw.split('|');
    const key = lessonKey(code, lessonType);
    if (!key || !inPlan.has(code) || !CLASS_NO.test(classNo)) continue;
    if (!pins.has(key) && pins.size >= MAX_KEYS) continue;
    pins.set(key, classNo);
  }
  const pinned: Record<string, string> = Object.fromEntries(pins);

  const skips = new Set<string>();
  for (const raw of q.getAll('s')) {
    if (skips.size >= MAX_KEYS) break;
    const [code = '', lessonType = ''] = raw.split('|');
    const key = lessonKey(code, lessonType);
    if (key && inPlan.has(code)) skips.add(key);
  }
  const skip = [...skips];

  const blocks: BusyBlock[] = [];
  for (const raw of q.getAll('b')) {
    if (blocks.length >= MAX_BLOCKS) break;
    const [day = '', startTime = '', endTime = '', weeksText = '', ...labelParts] = raw.split('|');
    const weeks = parseWeeks(weeksText);
    if (!blockTimesAllowed(day, startTime, endTime) || weeks.length === 0) continue;
    blocks.push({
      id: `block-${blocks.length + 1}`,
      label: cleanLabel(labelParts.join('|')) || 'Busy',
      day: day as Day,
      startTime,
      endTime,
      weeks,
    });
  }

  return { courses, pinned, skip, blocks };
}

export function planIsEmpty(plan: Plan): boolean {
  return plan.courses.length === 0 && plan.blocks.length === 0;
}

/*
 * Courses the student marked as taken in an earlier semester. The list is kept
 * in this browser beside the plan and is never put into a plan link: a shared
 * plan should not carry someone's record. It holds course codes only. The site
 * knows nothing more about them: not the grade, not whether a course counted.
 */

/** The most codes the taken list keeps. 52 Units at 2 Units a course is 26 courses; a few more leave room for one taken twice. */
export const MAX_TAKEN = 30;

/** True for text with the shape of a course code, such as IT5001 or IT5100A. */
export function isCourseCode(text: string): boolean {
  return CODE.test(text);
}

/** The taken list as it is stored: "IT5001,IT5004". */
export function encodeTaken(codes: readonly string[]): string {
  return codes.join(',');
}

/**
 * Reads a stored taken list. Codes of the known shape are kept, upper case,
 * each once and in their order, up to MAX_TAKEN. Anything else is dropped.
 * A code the snapshot does not hold is kept: the pages show it as a code.
 */
export function decodeTaken(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(',')) {
    if (out.length >= MAX_TAKEN) break;
    const code = part.trim().toUpperCase();
    if (CODE.test(code) && !out.includes(code)) out.push(code);
  }
  return out;
}

/** The list with the code added, or without it if it was there. A full list, or text that is not a code, changes nothing. */
export function withTakenToggled(taken: readonly string[], code: string): readonly string[] {
  if (taken.includes(code)) return taken.filter((c) => c !== code);
  if (taken.length >= MAX_TAKEN || !CODE.test(code)) return taken;
  return [...taken, code];
}
