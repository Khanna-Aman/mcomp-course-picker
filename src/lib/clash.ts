import { DAYS } from './types';
import type { BusyBlock, Course, Lesson, Offering, Semester } from './types';

/**
 * Timetable clash engine.
 *
 * A course offers one or more lesson types (lecture, tutorial, lab). Each
 * lesson type has one or more classes, and a student attends exactly one class
 * per lesson type. A set of courses fits when one class can be chosen for every
 * lesson type so that no two lessons overlap: same day, overlapping clock
 * times, and at least one teaching week in common. Comparing week by week is
 * what lets two half-semester courses share an evening.
 *
 * When nothing fits, the engine returns the choice with the fewest overlaps
 * (and, among those, the fewest clashing weeks) so the page can say exactly
 * which lessons collide and when.
 *
 * The engine may over-report a clash but must never hide one: a lesson with
 * no usable week list is assumed to meet every week, and the result is marked
 * approximate.
 */

const ALL_WEEKS_MASK = 0b11111111111110; // bits 1 to 13
const DEFAULT_EXAM_MINUTES = 120;
const SEARCH_NODE_LIMIT = 250_000;

export function toMinutes(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));
}

/** Week numbers outside the whole numbers 1 to 13 are dropped. */
export function weeksToMask(weeks: readonly number[]): number {
  let mask = 0;
  for (const w of weeks) {
    if (Number.isInteger(w) && w >= 1 && w <= 13) mask |= 1 << w;
  }
  return mask;
}

export function maskToWeeks(mask: number): number[] {
  const out: number[] = [];
  for (let w = 1; w <= 13; w += 1) if (mask & (1 << w)) out.push(w);
  return out;
}

export interface Slot {
  /** Course code, or the id of a busy block. */
  owner: string;
  kind: 'course' | 'block';
  lessonType: string;
  classNo: string;
  day: number;
  start: number;
  end: number;
  mask: number;
  /** True when the source gave no usable week list and every teaching week was assumed. */
  approximate: boolean;
  label: string;
}

export interface ClassOption {
  /** Every class number that meets at exactly these times. */
  classNos: string[];
  /** The lessons of the first class in `classNos`. */
  slots: Slot[];
  /** The lessons of each class in `classNos`, keyed by class number. */
  byClass: Record<string, Slot[]>;
}

export interface LessonGroup {
  /** `${code}|${lessonType}` */
  key: string;
  code: string;
  lessonType: string;
  options: ClassOption[];
}

export interface Conflict {
  a: Slot;
  b: Slot;
  /** Teaching weeks in which both lessons meet. */
  weeks: number[];
}

export interface ExamClash {
  a: string;
  b: string;
  aStart: string;
  bStart: string;
  /** True when either exam had no usable duration and two hours were assumed. */
  assumedDuration: boolean;
}

export interface Selection {
  semester: Semester;
  courses: readonly Course[];
  blocks?: readonly BusyBlock[];
  /** `${code}|${lessonType}` keys to leave out of the check. */
  skip?: readonly string[];
  /** Force one class: `${code}|${lessonType}` to a class number. */
  pinned?: Readonly<Record<string, string>>;
}

export interface CheckResult {
  /** True when a clash-free choice of classes exists. */
  fits: boolean;
  /** The chosen option per lesson group (clash-free, or the least-bad one). */
  assignment: Record<string, ClassOption>;
  /** Empty when `fits`. Otherwise the overlaps of the least-bad choice. */
  conflicts: Conflict[];
  examClashes: ExamClash[];
  /** Courses in the selection that NUSMods does not list for this semester. */
  notOffered: string[];
  /** Courses offered this semester for which NUSMods lists no lessons. */
  noTimetable: string[];
  /**
   * Pins that could not be honoured: the class number or the lesson type does
   * not exist this semester. Those lesson types were checked with every class
   * open, so the page must tell the student the pin was ignored.
   */
  unknownPins: string[];
  /** True when any lesson used the "every week" fallback. */
  approximate: boolean;
  /** False only if the search hit its safety limit before proving the result. */
  searchComplete: boolean;
}

export function offeringFor(course: Course, semester: Semester): Offering | undefined {
  return course.offerings.find((o) => o.semester === semester);
}

function uniqueByCode(courses: readonly Course[]): Course[] {
  const seen = new Set<string>();
  return courses.filter((c) => (seen.has(c.code) ? false : (seen.add(c.code), true)));
}

function lessonSlot(code: string, l: Lesson): Slot {
  const mask = Array.isArray(l.weeks) ? weeksToMask(l.weeks) : 0;
  return {
    owner: code,
    kind: 'course',
    lessonType: l.lessonType,
    classNo: l.classNo,
    day: DAYS.indexOf(l.day),
    start: toMinutes(l.startTime),
    end: toMinutes(l.endTime),
    // A date range, an empty list or a list with no valid week: assume every week.
    mask: mask === 0 ? ALL_WEEKS_MASK : mask,
    approximate: mask === 0,
    label: `${code} ${l.lessonType}`,
  };
}

function blockSlot(b: BusyBlock): Slot {
  return {
    owner: b.id,
    kind: 'block',
    lessonType: 'Busy',
    classNo: '',
    day: DAYS.indexOf(b.day),
    start: toMinutes(b.startTime),
    end: toMinutes(b.endTime),
    mask: weeksToMask(b.weeks),
    approximate: false,
    label: b.label,
  };
}

function signature(slots: readonly Slot[]): string {
  return slots
    .map((s) => `${s.day}:${s.start}:${s.end}:${s.mask}`)
    .sort()
    .join(',');
}

/** Groups a course's lessons by lesson type, merging classes that meet at identical times. */
export function lessonGroups(course: Course, semester: Semester): LessonGroup[] {
  const offering = offeringFor(course, semester);
  if (!offering) return [];
  const byType = new Map<string, Map<string, Slot[]>>();
  for (const l of offering.lessons) {
    const classes = byType.get(l.lessonType) ?? new Map<string, Slot[]>();
    byType.set(l.lessonType, classes);
    const slots = classes.get(l.classNo) ?? [];
    classes.set(l.classNo, slots);
    slots.push(lessonSlot(course.code, l));
  }
  const groups: LessonGroup[] = [];
  for (const [lessonType, classes] of [...byType].sort((x, y) => x[0].localeCompare(y[0]))) {
    const merged = new Map<string, ClassOption>();
    for (const [classNo, slots] of [...classes].sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true }))) {
      const sig = signature(slots);
      const existing = merged.get(sig);
      if (existing) {
        existing.classNos.push(classNo);
        existing.byClass[classNo] = slots;
      } else {
        merged.set(sig, { classNos: [classNo], slots, byClass: { [classNo]: slots } });
      }
    }
    groups.push({ key: `${course.code}|${lessonType}`, code: course.code, lessonType, options: [...merged.values()] });
  }
  return groups;
}

export function overlap(a: Slot, b: Slot): number {
  if (a.day !== b.day) return 0;
  if (!(a.start < b.end && b.start < a.end)) return 0;
  return a.mask & b.mask;
}

function sameClass(a: Slot, b: Slot): boolean {
  return a.kind === 'course' && b.kind === 'course' && a.owner === b.owner && a.lessonType === b.lessonType;
}

function conflictsBetween(option: readonly Slot[], placed: readonly Slot[]): Conflict[] {
  const out: Conflict[] = [];
  for (const a of option) {
    for (const b of placed) {
      if (sameClass(a, b)) continue;
      const common = overlap(a, b);
      if (common) out.push({ a: b, b: a, weeks: maskToWeeks(common) });
    }
  }
  return out;
}

function clashWeeks(conflicts: readonly Conflict[]): number {
  return conflicts.reduce((sum, c) => sum + c.weeks.length, 0);
}

export function examClashes(courses: readonly Course[], semester: Semester): ExamClash[] {
  const exams = uniqueByCode(courses)
    .map((c) => ({ code: c.code, o: offeringFor(c, semester) }))
    .filter((x): x is { code: string; o: Offering } => Boolean(x.o?.examDate))
    .map(({ code, o }) => {
      const start = Date.parse(o.examDate as string);
      const known = typeof o.examDuration === 'number' && Number.isFinite(o.examDuration) && o.examDuration > 0;
      const minutes = known ? (o.examDuration as number) : DEFAULT_EXAM_MINUTES;
      return { code, iso: o.examDate as string, start, end: start + minutes * 60_000, assumed: !known };
    })
    .filter((e) => !Number.isNaN(e.start));
  const out: ExamClash[] = [];
  for (let i = 0; i < exams.length; i += 1) {
    for (let j = i + 1; j < exams.length; j += 1) {
      const a = exams[i];
      const b = exams[j];
      if (a.start < b.end && b.start < a.end) {
        out.push({ a: a.code, b: b.code, aStart: a.iso, bStart: b.iso, assumedDuration: a.assumed || b.assumed });
      }
    }
  }
  return out;
}

interface Best {
  count: number;
  weeks: number;
  picks: ClassOption[];
  conflicts: Conflict[];
}

export function check(selection: Selection): CheckResult {
  const { semester } = selection;
  const courses = uniqueByCode(selection.courses);
  const skip = new Set(selection.skip ?? []);
  const pinned = selection.pinned ?? {};
  const notOffered: string[] = [];
  const noTimetable: string[] = [];
  const unknownPins: string[] = [];
  const groups: LessonGroup[] = [];

  for (const course of courses) {
    const offering = offeringFor(course, semester);
    if (!offering) {
      notOffered.push(course.code);
      continue;
    }
    if (offering.lessons.length === 0) {
      noTimetable.push(course.code);
      continue;
    }
    const courseGroups = lessonGroups(course, semester);
    for (const g of courseGroups) {
      if (skip.has(g.key)) continue;
      const pin = Object.prototype.hasOwnProperty.call(pinned, g.key) ? pinned[g.key] : undefined;
      if (pin === undefined) {
        groups.push(g);
        continue;
      }
      const match = g.options.find((o) => o.classNos.includes(pin));
      if (match) {
        // Use the pinned class's own lessons, so a clash names the class the student chose.
        groups.push({
          ...g,
          options: [{ classNos: [pin], slots: match.byClass[pin], byClass: { [pin]: match.byClass[pin] } }],
        });
      } else {
        unknownPins.push(g.key);
        groups.push(g);
      }
    }
    // A pin on a lesson type this course does not have this semester.
    const known = new Set(courseGroups.map((g) => g.key));
    for (const key of Object.keys(pinned)) {
      if (key.startsWith(`${course.code}|`) && !known.has(key) && !skip.has(key)) unknownPins.push(key);
    }
  }

  // Fewest choices first: fixed lessons are placed before flexible ones.
  groups.sort((x, y) => x.options.length - y.options.length || x.key.localeCompare(y.key));

  const fixed: Slot[] = (selection.blocks ?? []).map(blockSlot);
  const state: { best: Best | null; nodes: number; complete: boolean } = { best: null, nodes: 0, complete: true };

  const picks: ClassOption[] = [];
  const walk = (i: number, placed: Slot[], conflicts: Conflict[], weeks: number): void => {
    const best = state.best;
    if (best !== null) {
      if (best.count === 0) return;
      if (conflicts.length > best.count) return;
      if (conflicts.length === best.count && weeks >= best.weeks) return;
    }
    if (i === groups.length) {
      state.best = { count: conflicts.length, weeks, picks: [...picks], conflicts: [...conflicts] };
      return;
    }
    state.nodes += 1;
    if (state.nodes > SEARCH_NODE_LIMIT) {
      state.complete = false;
      return;
    }
    // Try the options that add the fewest overlaps, then the fewest clashing weeks, first.
    const ranked = groups[i].options
      .map((option) => {
        const added = conflictsBetween(option.slots, placed);
        return { option, added, addedWeeks: clashWeeks(added) };
      })
      .sort((x, y) => x.added.length - y.added.length || x.addedWeeks - y.addedWeeks);
    for (const { option, added, addedWeeks } of ranked) {
      picks.push(option);
      walk(
        i + 1,
        [...placed, ...option.slots],
        added.length ? [...conflicts, ...added] : conflicts,
        weeks + addedWeeks,
      );
      picks.pop();
      if (state.best !== null && state.best.count === 0) return;
    }
  };
  walk(0, fixed, [], 0);

  const found = state.best;
  const assignment: Record<string, ClassOption> = {};
  if (found) groups.forEach((g, i) => (assignment[g.key] = found.picks[i]));
  const usedSlots = found ? found.picks.flatMap((p) => p.slots) : [];

  return {
    fits: found !== null && found.count === 0,
    assignment,
    conflicts: found ? found.conflicts : [],
    examClashes: examClashes(courses, semester),
    notOffered,
    noTimetable,
    unknownPins: [...new Set(unknownPins)].sort(),
    approximate: usedSlots.some((s) => s.approximate),
    searchComplete: state.complete || (found !== null && found.count === 0),
  };
}

/** Would `candidate` fit beside an existing selection? */
export function checkWith(base: Selection, candidate: Course): CheckResult {
  if (base.courses.some((c) => c.code === candidate.code)) return check(base);
  return check({ ...base, courses: [...base.courses, candidate] });
}
