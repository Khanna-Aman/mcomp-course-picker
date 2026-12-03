import type { CheckResult } from '../../lib/clash';

/**
 * The one-line answer of the clash check. It claims "every class can be
 * attended" only when the check covered every lesson of every course in the
 * plan; otherwise it says what it did check.
 */

export type VerdictKind = 'empty' | 'unchecked' | 'unfinished' | 'fits' | 'clash';

export interface Verdict {
  kind: VerdictKind;
  heading: string;
  /** False when some course or lesson in the plan is outside the check. */
  covered: boolean;
}

export interface VerdictInput {
  /** Codes in the plan, including the ones the snapshot does not hold. */
  courseCount: number;
  unknownCount: number;
  /** Lesson types the student left out of the check. */
  skippedCount: number;
  result: Pick<CheckResult, 'fits' | 'assignment' | 'conflicts' | 'notOffered' | 'noTimetable'>;
}

export function verdictOf({ courseCount, unknownCount, skippedCount, result }: VerdictInput): Verdict {
  const outside = unknownCount + skippedCount + result.notOffered.length + result.noTimetable.length;
  const covered = outside === 0;
  if (courseCount === 0) return { kind: 'empty', heading: 'Nothing chosen yet', covered };
  const clashes = result.conflicts.length;
  if (clashes > 0) return { kind: 'clash', heading: clashes === 1 ? '1 clash' : `${clashes} clashes`, covered };
  if (!result.fits) return { kind: 'unfinished', heading: 'The check did not finish', covered };
  if (Object.keys(result.assignment).length === 0) {
    return { kind: 'unchecked', heading: 'Nothing to check yet', covered };
  }
  // "Class" in the heading: exams are checked apart, and an exam overlap shows in its own box under this one.
  return {
    kind: 'fits',
    heading: covered ? 'No class clashes: every class can be attended' : 'No class clashes among the classes checked',
    covered,
  };
}
