import { check, offeringFor } from './clash';
import type { CheckResult, Conflict, ExamClash, Selection, Slot } from './clash';
import { compressWeeks, examStart } from './format';
import { DAYS } from './types';
import type { Course } from './types';

/**
 * Plain-words answers built on the clash engine: how to describe one overlap,
 * and whether one more course fits beside the plan. The Planner, the course
 * cards and the quiz all use these, so they always say the same thing.
 */

function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h < 10 ? '0' : ''}${h}${m < 10 ? '0' : ''}${m}`;
}

function weeksText(weeks: readonly number[]): string {
  if (weeks.length === 13) return 'every week';
  return `week${weeks.length === 1 ? '' : 's'} ${compressWeeks(weeks)}`;
}

/** "CS5242 Lecture class 1, Thu 1830 to 2030" or "your block "Job", Tue 1800 to 2000". */
export function describeSlot(s: Slot): string {
  const when = `${DAYS[s.day].slice(0, 3)} ${hhmm(s.start)} to ${hhmm(s.end)}`;
  if (s.kind === 'block') return `your block "${s.label}", ${when}`;
  return `${s.owner} ${s.lessonType} class ${s.classNo}, ${when}`;
}

interface Coded {
  code: string;
  aliases: readonly string[];
}

/** True when NUSMods lists one course as another code for the other's class. An alias named on one side only counts. */
export function sameClass(a: Coded, b: Coded): boolean {
  return a.code !== b.code && (a.aliases.includes(b.code) || b.aliases.includes(a.code));
}

/** The codes among `others` that NUSMods lists as the same class as `course`, in their order. */
export function sameClassCodes(course: Coded, others: readonly Coded[]): string[] {
  return others.filter((o) => sameClass(course, o)).map((o) => o.code);
}

/**
 * The one sentence every page uses for two codes of one class:
 * "NUSMods lists it as another code for CS4246". Pass `subject` to name the
 * course instead of "it".
 */
export function sameClassText(other: string, subject = 'it'): string {
  return `NUSMods lists ${subject} as another code for ${other}`;
}

/**
 * One overlap as a sentence, naming both lessons and the weeks they share.
 * With `aliasesOf` (a course code to the other codes NUSMods lists for its
 * class), an overlap between two codes of one class says so.
 */
export function describeConflict(c: Conflict, aliasesOf?: (code: string) => readonly string[]): string {
  const text = `${describeSlot(c.a)} overlaps ${describeSlot(c.b)} in ${weeksText(c.weeks)}`;
  if (!aliasesOf || c.a.kind !== 'course' || c.b.kind !== 'course') return text;
  const a = { code: c.a.owner, aliases: aliasesOf(c.a.owner) };
  const b = { code: c.b.owner, aliases: aliasesOf(c.b.owner) };
  return sameClass(a, b) ? `${text}. ${sameClassText(a.code, b.code)}` : text;
}

export type FitKind = 'in-plan' | 'not-offered' | 'no-timetable' | 'clash' | 'exam-clash' | 'fits';

export interface Fit {
  kind: FitKind;
  /** One short line for a list row. */
  text: string;
  /** Overlaps that involve the candidate course. Empty unless kind is "clash". */
  conflicts: Conflict[];
  /** Exam overlaps that involve the candidate course. */
  examClashes: ExamClash[];
  /** True when a lesson had no usable week list and every week was assumed. */
  approximate: boolean;
  /** False if the search stopped at its safety limit; the answer is then a best effort. */
  complete: boolean;
  /** Codes in the plan that NUSMods lists as the same class as this course. */
  sameClass: string[];
}

function otherSide(c: Conflict, code: string): Slot {
  return c.a.kind === 'course' && c.a.owner === code ? c.b : c.a;
}

/**
 * "Clashes with CS5242 on Mon (every week); your block "Job" on Tue (weeks 1
 * to 6)". One entry per course or block, however many of its lessons the
 * candidate meets; the weeks of lessons on one day are merged.
 */
function clashText(conflicts: readonly Conflict[], code: string): string {
  const byWho = new Map<string, Map<number, Set<number>>>();
  for (const c of conflicts) {
    const other = otherSide(c, code);
    const who = other.kind === 'block' ? `your block "${other.label}"` : other.owner;
    const days = byWho.get(who) ?? new Map<number, Set<number>>();
    byWho.set(who, days);
    const weeks = days.get(other.day) ?? new Set<number>();
    days.set(other.day, weeks);
    for (const w of c.weeks) weeks.add(w);
  }
  const parts = [...byWho].map(([who, days]) => {
    const when = [...days]
      .sort(([x], [y]) => x - y)
      .map(([day, weeks]) => `${DAYS[day].slice(0, 3)} (${weeksText([...weeks].sort((x, y) => x - y))})`);
    return `${who} on ${when.join(' and ')}`;
  });
  const shown = parts.slice(0, 2).join('; ');
  return `Clashes with ${shown}${parts.length > 2 ? `; and ${parts.length - 2} more` : ''}`;
}

/**
 * Would `candidate` fit beside the plan? `baseResult` is check(base), passed in
 * so a list of a hundred candidates does not recompute it a hundred times.
 *
 * When the plan already clashes with itself, a candidate "fits" if adding it
 * leaves the number of overlaps unchanged, and the text says "Adds no new
 * clash" rather than "fits".
 *
 * When NUSMods lists the candidate as another code for a course in the plan,
 * the text says so (sameClassText) instead of calling the shared lessons an
 * ordinary clash.
 */
export function fitOf(base: Selection, baseResult: CheckResult, candidate: Course): Fit {
  const empty = { conflicts: [], examClashes: [], approximate: false, complete: true };
  const inPlan = base.courses.some((c) => c.code === candidate.code);
  const twins = sameClassCodes(candidate, base.courses);
  if (inPlan) return { kind: 'in-plan', text: 'In your plan', ...empty, sameClass: twins };
  const twinText = twins.map((code) => sameClassText(code)).join('. ');
  /** The answer, with the same-class sentence after it when there is one. */
  const said = (text: string) => (twinText ? `${text}. ${twinText}` : text);

  const offering = offeringFor(candidate, base.semester);
  if (!offering) {
    return {
      kind: 'not-offered',
      text: said(`NUSMods lists no Semester ${base.semester} class`),
      ...empty,
      sameClass: twins,
    };
  }
  if (offering.lessons.length === 0) {
    return { kind: 'no-timetable', text: said('No timetable on NUSMods'), ...empty, sameClass: twins };
  }

  const result = check({ ...base, courses: [...base.courses, candidate] });
  const involves = (c: Conflict) =>
    (c.a.kind === 'course' && c.a.owner === candidate.code) || (c.b.kind === 'course' && c.b.owner === candidate.code);
  const exams = result.examClashes.filter((e) => e.a === candidate.code || e.b === candidate.code);
  const shared = { approximate: result.approximate, complete: result.searchComplete, sameClass: twins };

  if (result.conflicts.length > baseResult.conflicts.length) {
    const mine = result.conflicts.filter(involves);
    // Overlaps with another code of the same class are said by the same-class sentence, not as a clash.
    const others = mine.filter((c) => {
      const other = otherSide(c, candidate.code);
      return !(other.kind === 'course' && twins.includes(other.owner));
    });
    let text: string;
    if (others.length > 0) text = [twinText, clashText(others, candidate.code)].filter(Boolean).join('. ');
    else if (mine.length > 0 && twinText) text = twinText;
    // If the best arrangement moved the overlap elsewhere, say only that it adds one.
    else text = said('Adds a clash to your plan');
    return { kind: 'clash', text, conflicts: mine, examClashes: exams, ...shared };
  }
  if (exams.length > 0) {
    const first = exams[0];
    const other = first.a === candidate.code ? first.b : first.a;
    const otherStart = first.a === candidate.code ? first.bStart : first.aStart;
    // A plan that already clashes has no classes that "fit": say what the fits line says, then the exam.
    const classes = baseResult.fits ? 'Classes fit' : 'Adds no new clash';
    const assumed = first.assumedDuration ? ', two hours assumed' : '';
    return {
      kind: 'exam-clash',
      text: said(`${classes}, but the exam overlaps ${other} (${examStart(otherStart)}${assumed})`),
      conflicts: [],
      examClashes: exams,
      ...shared,
    };
  }
  return {
    kind: 'fits',
    text: said(baseResult.fits ? 'No clash with your plan' : 'Adds no new clash'),
    conflicts: [],
    examClashes: [],
    ...shared,
  };
}
