import { offeringFor } from '../../lib/clash';
import type { Fit, FitKind } from '../../lib/fit';
import type { Course, CourseGroup, Semester } from '../../lib/types';

/**
 * Searching the courses and filtering the list of other courses. The fit of
 * each course comes from fitOf in src/lib/fit.ts; nothing here decides whether
 * a course clashes.
 */

export const GROUP_ORDER: readonly CourseGroup[] = ['essential', 'industry-readiness', 'elective'];

/** This site's sorting by course code, not a ruling on what counts toward the degree. */
export const GROUP_LABEL: Record<CourseGroup, string> = {
  essential: 'IT50xx code',
  'industry-readiness': 'Industry readiness',
  elective: 'Elective',
};

export interface FitRow {
  course: Course;
  fit: Fit;
}

export interface FitFilters {
  query: string;
  group: CourseGroup | 'all';
  level: 4000 | 5000 | 'all';
  onlyFit: boolean;
}

export const NO_FILTERS: FitFilters = { query: '', group: 'all', level: 'all', onlyFit: false };

function byGroupThenCode(a: Course, b: Course): number {
  return GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.code.localeCompare(b.code);
}

/** Every course NUSMods lists for the semester, by degree bucket and then by code. */
export function offeredCourses(courses: Iterable<Course>, semester: Semester): Course[] {
  return [...courses].filter((c) => offeringFor(c, semester) !== undefined).sort(byGroupThenCode);
}

/**
 * The courses the list of other courses checks: every offered course that is
 * not in the plan. Courses marked as taken are left out unless `showTaken`;
 * `takenOut` names the ones that leaves out, so the page can say which.
 */
export function otherCourses(
  offered: readonly Course[],
  inPlan: ReadonlySet<string>,
  isTaken: (code: string) => boolean,
  showTaken: boolean,
): { courses: Course[]; takenOut: string[]; takenHere: number } {
  const others = offered.filter((c) => !inPlan.has(c.code));
  const takenCodes = others.filter((c) => isTaken(c.code)).map((c) => c.code);
  return {
    courses: showTaken ? others : others.filter((c) => !isTaken(c.code)),
    takenOut: showTaken ? [] : takenCodes,
    takenHere: takenCodes.length,
  };
}

/**
 * How well a course matches what was typed, lower is better, or -1 for no
 * match. A code match beats a title match; in a title every typed word must
 * appear. "cs 5242" matches CS5242.
 */
export function matchRank(course: Pick<Course, 'code' | 'title'>, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const code = course.code.toLowerCase();
  const title = course.title.toLowerCase();
  const compact = q.replace(/\s+/g, '');
  if (code === compact) return 0;
  if (code.startsWith(compact)) return 1;
  if (code.includes(compact)) return 2;
  const words = q.split(/\s+/);
  if (!words.every((w) => title.includes(w) || code.includes(w))) return -1;
  if (title.startsWith(q)) return 3;
  const titleWords = title.split(/[^a-z0-9]+/);
  if (words.every((w) => titleWords.some((t) => t.startsWith(w)) || code.includes(w))) return 4;
  return 5;
}

/** The best matches for the add-a-course box, and how many courses matched in all. */
export function searchCourses(
  courses: readonly Course[],
  query: string,
  limit: number,
): { matches: Course[]; total: number } {
  const ranked = courses
    .map((course) => ({ course, rank: matchRank(course, query) }))
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.course.code.localeCompare(b.course.code));
  return { matches: ranked.slice(0, limit).map((x) => x.course), total: ranked.length };
}

/** The rows that pass every filter, in their original order. */
export function filterRows(rows: readonly FitRow[], filters: FitFilters): FitRow[] {
  const hasQuery = filters.query.trim() !== '';
  return rows.filter(({ course, fit }) => {
    if (filters.onlyFit && fit.kind !== 'fits') return false;
    if (filters.group !== 'all' && course.group !== filters.group) return false;
    if (filters.level !== 'all' && course.level !== filters.level) return false;
    if (hasQuery && matchRank(course, filters.query) < 0) return false;
    return true;
  });
}

/** How many rows fit, and how many cannot be checked because NUSMods has no timetable for them yet. */
export function countFits(rows: readonly FitRow[]): { total: number; fits: number; unchecked: number } {
  let fits = 0;
  let unchecked = 0;
  for (const { fit } of rows) {
    if (fit.kind === 'fits') fits += 1;
    else if (fit.kind === 'no-timetable' || fit.kind === 'not-offered') unchecked += 1;
  }
  return { total: rows.length, fits, unchecked };
}

/** How many rows have one kind of answer, for example classes that fit beside an exam that overlaps. */
export function countKind(rows: readonly FitRow[], kind: FitKind): number {
  return rows.filter((row) => row.fit.kind === kind).length;
}

/**
 * The words of one row: the answer from fitOf, then what limits it. With an
 * empty plan the answer "No clash with your plan" would repeat on every row,
 * so it is left out there and only the exceptions keep their text.
 */
export function fitNotes(fit: Pick<Fit, 'kind' | 'text' | 'approximate' | 'complete'>, emptyPlan: boolean): string {
  const parts: string[] = [];
  if (!(emptyPlan && fit.kind === 'fits')) parts.push(fit.text);
  if (fit.approximate) parts.push('A lesson with no week list was assumed to meet every week');
  if (!fit.complete) parts.push('The search stopped early, so this is a best effort');
  return parts.length > 1 ? `${parts.join('. ')}.` : (parts[0] ?? '');
}

/** Rows split by degree bucket, in bucket order, without the empty buckets. */
export function byGroup(rows: readonly FitRow[]): { group: CourseGroup; rows: FitRow[] }[] {
  return GROUP_ORDER.map((group) => ({ group, rows: rows.filter((r) => r.course.group === group) })).filter(
    (g) => g.rows.length > 0,
  );
}
