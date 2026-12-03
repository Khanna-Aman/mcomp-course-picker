import { TOPICS } from '../../lib/cards';
import type { Card, Topic } from '../../lib/cards';
import { offeringFor } from '../../lib/clash';
import type { CheckResult, Conflict, Slot } from '../../lib/clash';
import { sameClass, sameClassText } from '../../lib/fit';
import type { Fit } from '../../lib/fit';
import { describeLesson, isEvening } from '../../lib/format';
import { DAYS } from '../../lib/types';
import type { Course, CourseGroup, Lesson, Offering, Semester } from '../../lib/types';

/**
 * Pure logic behind the course catalogue page: how a timetable is laid out in
 * words, and how the list is filtered and sorted. Nothing here states more
 * than the snapshot and the card file hold.
 */

/** The most courses a plan keeps: the store refuses one more. */
export { MAX_COURSES as PLAN_COURSE_LIMIT } from '../../lib/plan';

// Timetable ---------------------------------------------------------------

export interface ClassTimes {
  /** Every class number that meets at exactly these times. */
  classNos: string[];
  lessons: Lesson[];
  /** One entry per distinct meeting of the class, in week order. A class with two entries meets twice a week. */
  times: string[];
}

export interface LessonTypeTimes {
  lessonType: string;
  lecture: boolean;
  /** Classes that meet at different times. A student attends one class per lesson type. */
  classes: ClassTimes[];
}

export function isLectureType(lessonType: string): boolean {
  return /lecture/i.test(lessonType);
}

function lessonOrder(l: Lesson): number {
  return DAYS.indexOf(l.day) * 10_000 + Number(l.startTime);
}

/**
 * An offering's lessons by lesson type and class, lecture types first. Classes
 * that meet at identical times are merged. Unlike a flat list of times, this
 * keeps apart "one class that meets twice a week" and "two classes to pick from".
 */
export function timetable(offering: Offering): LessonTypeTimes[] {
  const byType = new Map<string, Map<string, Lesson[]>>();
  for (const l of offering.lessons) {
    const classes = byType.get(l.lessonType) ?? new Map<string, Lesson[]>();
    byType.set(l.lessonType, classes);
    const lessons = classes.get(l.classNo) ?? [];
    classes.set(l.classNo, lessons);
    lessons.push(l);
  }
  const rows: LessonTypeTimes[] = [];
  for (const [lessonType, classes] of byType) {
    const merged = new Map<string, ClassTimes>();
    for (const [classNo, unsorted] of [...classes].sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }))) {
      const lessons = [...unsorted].sort((a, b) => lessonOrder(a) - lessonOrder(b));
      const times = [...new Set(lessons.map(describeLesson))];
      const key = times.join('|');
      const same = merged.get(key);
      if (same) same.classNos.push(classNo);
      else merged.set(key, { classNos: [classNo], lessons, times });
    }
    rows.push({
      lessonType,
      lecture: isLectureType(lessonType),
      classes: [...merged.values()].sort((a, b) => lessonOrder(a.lessons[0]) - lessonOrder(b.lessons[0])),
    });
  }
  return rows.sort((a, b) => Number(b.lecture) - Number(a.lecture) || a.lessonType.localeCompare(b.lessonType));
}

export interface MeetPart {
  lessonType: string;
  text: string;
}

/**
 * The short "when it meets" line of a card, lecture first. One class: its
 * times. Two single-meeting classes: both, joined by "or". More than that:
 * a count, because the full list is in the card's details.
 */
export function meetParts(offering: Offering): MeetPart[] {
  return timetable(offering).map(({ lessonType, classes }) => {
    if (classes.length === 1) return { lessonType, text: classes[0].times.join(' and ') };
    if (classes.length === 2 && classes.every((c) => c.times.length === 1)) {
      return { lessonType, text: classes.map((c) => c.times[0]).join(' or ') };
    }
    return { lessonType, text: `${classes.length} class times to choose from` };
  });
}

/**
 * True when every lecture type has a class whose meetings all start at 1800 or
 * later. A course with no lecture is judged on all its lesson types instead.
 */
export function eveningOnly(offering: Offering): boolean {
  const rows = timetable(offering);
  const lectures = rows.filter((r) => r.lecture);
  const scope = lectures.length > 0 ? lectures : rows;
  return scope.length > 0 && scope.every((r) => r.classes.some((c) => c.lessons.every(isEvening)));
}

// NUSMods workload --------------------------------------------------------

const WORKLOAD_LABELS = ['Lecture', 'Tutorial', 'Laboratory', 'Project', 'Preparation'];

/** The five weekly-hour figures with their labels, or null when NUSMods does not give exactly five numbers. */
export function workloadRows(workload: readonly number[] | null): { label: string; hours: number }[] | null {
  if (!workload || workload.length !== WORKLOAD_LABELS.length) return null;
  if (!workload.every((h) => typeof h === 'number' && Number.isFinite(h))) return null;
  return WORKLOAD_LABELS.map((label, i) => ({ label, hours: workload[i] }));
}

// Filtering and sorting ---------------------------------------------------

export interface Row {
  course: Course;
  /** The offering in the semester being planned, if NUSMods lists one. */
  offering: Offering | undefined;
  topics: Topic[];
  evening: boolean;
  /** True when the offering exists and NUSMods lists no exam date for it. */
  noExam: boolean;
}

export function buildRow(course: Course, semester: Semester, cards: ReadonlyMap<string, Card>): Row {
  const offering = offeringFor(course, semester);
  return {
    course,
    offering,
    topics: (cards.get(course.code)?.topics ?? []).filter((t) => Object.prototype.hasOwnProperty.call(TOPICS, t)),
    evening: offering !== undefined && eveningOnly(offering),
    noExam: offering !== undefined && offering.examDate === null,
  };
}

export type GroupFilter = CourseGroup | 'all';
export type LevelFilter = 4000 | 5000 | 'all';

export interface Filters {
  text: string;
  group: GroupFilter;
  level: LevelFilter;
  /** A course matches when it has any of these. Empty means no topic filter. */
  topics: Topic[];
  /** On by default: hide courses with no class in the semester being planned. */
  offered: boolean;
  evening: boolean;
  noExam: boolean;
  /** Only courses already in the plan, or whose classes and exam do not clash with it. */
  fits: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  text: '',
  group: 'all',
  level: 'all',
  topics: [],
  offered: true,
  evening: false,
  noExam: false,
  fits: false,
};

/** How many filters differ from the defaults (the search box counts as one). */
export function filtersChanged(f: Filters): number {
  return (
    Number(f.text.trim() !== '') +
    Number(f.group !== 'all') +
    Number(f.level !== 'all') +
    Number(f.topics.length > 0) +
    Number(!f.offered) +
    Number(f.evening) +
    Number(f.noExam) +
    Number(f.fits)
  );
}

/** The words of a search, lower case. Full-width letters and other compatibility forms are folded to plain ones first. */
export function searchWords(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Every word typed must match the code (anywhere in it) or the start of a word
 * in the title, so "IS" finds IS courses and not "Vision". Case and spacing do
 * not matter. An empty box matches everything; a box holding only characters
 * that no code or title can match (say "%") matches nothing.
 */
export function textMatches(course: Pick<Course, 'code' | 'title'>, text: string): boolean {
  if (text.trim() === '') return true;
  const words = searchWords(text);
  if (words.length === 0) return false;
  const code = course.code.toLowerCase();
  const titleWords = course.title.toLowerCase().split(/[^a-z0-9]+/);
  return words.every((word) => code.includes(word) || titleWords.some((t) => t.startsWith(word)));
}

/** `fit` is the course's fit against the plan, or undefined when the plan is empty (the fit filter is then ignored). */
export function matches(row: Row, f: Filters, fit: Fit | undefined): boolean {
  const { course } = row;
  if (!textMatches(course, f.text)) return false;
  if (f.group !== 'all' && course.group !== f.group) return false;
  if (f.level !== 'all' && course.level !== f.level) return false;
  if (f.topics.length > 0 && !row.topics.some((t) => f.topics.includes(t))) return false;
  if (f.offered && !row.offering) return false;
  if (f.evening && !row.evening) return false;
  if (f.noExam && !row.noExam) return false;
  if (f.fits && fit !== undefined && fit.kind !== 'fits' && fit.kind !== 'in-plan') return false;
  return true;
}

/** The rows in course-code order, the only order the page offers. */
export function sortRows(rows: readonly Row[]): Row[] {
  return [...rows].sort((a, b) => a.course.code.localeCompare(b.course.code));
}

/** The topics that at least one listed course carries, in the order the topic list defines. */
export function usedTopics(rows: readonly Pick<Row, 'topics'>[]): Topic[] {
  const used = new Set<string>();
  for (const row of rows) for (const t of row.topics) used.add(t);
  return (Object.keys(TOPICS) as Topic[]).filter((t) => used.has(t));
}

// Clashes inside the plan ---------------------------------------------------

function slotName(s: Slot): string {
  return s.kind === 'block' ? `your block "${s.label}"` : s.owner;
}

function involves(c: Conflict, code: string): boolean {
  return (c.a.kind === 'course' && c.a.owner === code) || (c.b.kind === 'course' && c.b.owner === code);
}

/**
 * Which things in the plan overlap, as "CS5228 and CS5340", one entry per pair
 * however many of their lessons collide. Taken from the plan's own check, which
 * holds the choice of classes with the fewest overlaps. With `aliasesOf`, two
 * codes for one class carry the same-class sentence: "CS4246 and CS5446
 * (NUSMods lists CS5446 as another code for CS4246)".
 */
export function clashPairs(conflicts: readonly Conflict[], aliasesOf?: (code: string) => readonly string[]): string[] {
  const pairs: string[] = [];
  for (const c of conflicts) {
    const [first, second] = [slotName(c.a), slotName(c.b)].sort();
    const twins =
      aliasesOf !== undefined &&
      c.a.kind === 'course' &&
      c.b.kind === 'course' &&
      sameClass({ code: first, aliases: aliasesOf(first) }, { code: second, aliases: aliasesOf(second) });
    const pair = `${first} and ${second}${twins ? ` (${sameClassText(first, second)})` : ''}`;
    if (!pairs.includes(pair)) pairs.push(pair);
  }
  return pairs;
}

/**
 * The fit of a course that is in the plan says only "In your plan". When the
 * plan clashes with itself, this adds the overlaps and exam overlaps that
 * involve the course, so its card can say which of the plan's lessons collide.
 */
export function withPlanClashes(fit: Fit, code: string, planResult: CheckResult): Fit {
  if (fit.kind !== 'in-plan') return fit;
  const conflicts = planResult.conflicts.filter((c) => involves(c, code));
  const examClashes = planResult.examClashes.filter((e) => e.a === code || e.b === code);
  if (conflicts.length === 0 && examClashes.length === 0) return fit;
  return { ...fit, conflicts, examClashes };
}

/**
 * What a course in the plan overlaps there: "Clashes there with CS5228 and
 * IT5007." Another code for the same class in the plan gets the same-class
 * sentence instead. Empty when there is nothing to say.
 */
export function ownClashNote(fit: Fit, code: string): string {
  if (fit.kind !== 'in-plan') return '';
  // Courses first, then busy blocks, each in the order the check found them.
  const courses: string[] = [];
  const blocks: string[] = [];
  for (const c of fit.conflicts) {
    const other = c.a.kind === 'course' && c.a.owner === code ? c.b : c.a;
    if (other.kind === 'course' && fit.sameClass.includes(other.owner)) continue;
    const list = other.kind === 'block' ? blocks : courses;
    if (!list.includes(slotName(other))) list.push(slotName(other));
  }
  const others = [...courses, ...blocks];
  const exams = fit.examClashes.map((e) => (e.a === code ? e.b : e.a));
  const parts: string[] = fit.sameClass.map((other) => `${sameClassText(other)}.`);
  if (others.length > 0) parts.push(`Clashes there with ${joinList(others)}.`);
  if (exams.length > 0) parts.push(`Its exam overlaps the ${joinList(exams)} exam${exams.length === 1 ? '' : 's'}.`);
  return parts.join(' ');
}

/** "A", "A and B", "A, B and C". */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// The linked course ---------------------------------------------------------

/**
 * The course code a link asks for, upper case, or null when the link names none.
 * `shown` is the text safe to print back: only letters and digits of a plausible
 * length, so a hand-made link cannot put odd characters on the page.
 */
export function wantedCode(param: string | null): { code: string; shown: string } | null {
  if (param === null) return null;
  const code = param.trim().toUpperCase();
  if (code === '') return null;
  return { code, shown: /^[A-Z0-9]{1,12}$/.test(code) ? code : '' };
}
