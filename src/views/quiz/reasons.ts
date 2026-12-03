import { TOPICS } from '../../lib/cards';
import type { Card, Topic } from '../../lib/cards';
import type { CheckResult } from '../../lib/clash';
import type { Reason } from '../../lib/quiz';

/**
 * Wording helpers for the quiz page. Nothing here scores anything: the rule
 * is src/lib/quiz.ts, and these only sort and describe what it returned.
 */

/** The most courses a plan keeps: the store refuses one more, so the page stops offering "Add to plan" at this count. */
export { MAX_COURSES as PLAN_COURSE_LIMIT } from '../../lib/plan';

export interface ReasonGroups {
  /** Reasons that gave points, in the order the rule produced them. */
  matched: Reason[];
  /** Answers the course does not meet. */
  missed: string[];
  /** Answers the site cannot judge from its data. */
  unknown: string[];
}

/**
 * Splits a course's reasons into the three groups the page shows. Two answers
 * can produce the same sentence (lecture time and free days both need a
 * timetable); a repeated sentence that carries no points is shown once.
 */
export function groupReasons(reasons: readonly Reason[]): ReasonGroups {
  const groups: ReasonGroups = { matched: [], missed: [], unknown: [] };
  for (const r of reasons) {
    if (r.kind === 'matched') groups.matched.push(r);
    else if (!groups[r.kind].includes(r.text)) groups[r.kind].push(r.text);
  }
  return groups;
}

export function pointsText(points: number): string {
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}

/** "A", "A and B", "A, B and C". */
export function listText(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The topics worth offering as checkboxes: those at least one card uses, in
 * the order TOPICS declares them. With `codes`, only the cards of those
 * courses count, so the form never offers a topic no listed course has.
 */
export function offeredTopics(cards: Iterable<Card>, codes?: ReadonlySet<string>): Topic[] {
  const used = new Set<string>();
  for (const card of cards) {
    if (codes && !codes.has(card.code)) continue;
    for (const t of card.topics) used.add(t);
  }
  return (Object.keys(TOPICS) as Topic[]).filter((t) => used.has(t));
}

function pinText(key: string): string {
  const [code = '', lessonType = ''] = key.split('|');
  return `${code} ${lessonType}`.trim();
}

/**
 * Sentences about the reader's own plan that change how far the fit lines can
 * be trusted. Every odd state of a plan gets a sentence here, so none of them
 * passes in silence.
 */
export function planNotes(result: CheckResult, unknownCodes: readonly string[], semester: number): string[] {
  const notes: string[] = [];
  const many = (n: number, one: string, more: string) => (n === 1 ? one : more);

  if (unknownCodes.length > 0) {
    const n = unknownCodes.length;
    notes.push(
      `Your plan holds ${listText(unknownCodes)}, which ${many(n, 'is', 'are')} not in this site's snapshot. The fit lines leave ${many(n, 'it', 'them')} out.`,
    );
  }
  if (result.notOffered.length > 0) {
    const n = result.notOffered.length;
    notes.push(
      `NUSMods lists no Semester ${semester} class for ${listText(result.notOffered)} in your plan, so the fit lines cannot check against ${many(n, 'it', 'them')}.`,
    );
  }
  if (result.noTimetable.length > 0) {
    const n = result.noTimetable.length;
    notes.push(
      `${listText(result.noTimetable)} in your plan ${many(n, 'has', 'have')} no timetable on NUSMods, so the fit lines cannot check against ${many(n, 'it', 'them')}.`,
    );
  }
  if (result.unknownPins.length > 0) {
    const n = result.unknownPins.length;
    notes.push(
      `${many(n, 'A class you pinned is', 'Classes you pinned are')} not on NUSMods for Semester ${semester} (${listText(result.unknownPins.map(pinText))}). The fit lines treat every class of ${many(n, 'that lesson', 'those lessons')} as open.`,
    );
  }
  if (result.approximate) {
    notes.push(
      'A lesson in your plan has no week list on NUSMods, so it is assumed to meet every week. A clash shown here may not be real, but none is hidden.',
    );
  }
  if (!result.searchComplete) {
    notes.push('The clash search stopped at its safety limit for your plan, so the fit lines are a best effort.');
  }
  if (!result.fits) {
    notes.push(
      'Your plan already has a clash. "Adds no new clash" means the course leaves the number of overlaps unchanged.',
    );
  }
  return notes;
}
