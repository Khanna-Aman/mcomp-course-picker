import type { Course, CourseGroup } from './types';

/**
 * Plain counts over the courses in a plan. These are arithmetic and text
 * matching only: the page puts each count beside the sourced rule it relates
 * to and never decides on its own whether a plan is allowed.
 */

export interface PreclusionMention {
  /** The course whose NUSMods preclusion text was read. */
  course: string;
  /** A course in the plan that the text names. */
  names: string;
  /** The preclusion text, as NUSMods gives it. */
  text: string;
}

export interface PlanCounts {
  courses: number;
  units: number;
  byGroup: Record<CourseGroup, { codes: string[]; units: number }>;
  /** Elective courses with a level-4000 code. */
  level4000Electives: string[];
  /** Pairs in the plan where NUSMods lists one code as another code for the other. */
  sameClass: [string, string][];
  preclusionMentions: PreclusionMention[];
}

const CODE_IN_TEXT = /\b[A-Z]{2,4}\d{4}[A-Z]{0,2}\b/g;

/** Every course code that appears in a piece of NUSMods requisite text. */
export function codesIn(text: string): string[] {
  // "AY2026" has the shape of a course code but is an academic year.
  return [...new Set(text.match(CODE_IN_TEXT) ?? [])].filter((code) => !/^AY\d{4}$/.test(code));
}

export function planCounts(courses: readonly Course[]): PlanCounts {
  const seen = new Set<string>();
  const unique = courses.filter((c) => (seen.has(c.code) ? false : (seen.add(c.code), true)));
  const byGroup: PlanCounts['byGroup'] = {
    essential: { codes: [], units: 0 },
    'industry-readiness': { codes: [], units: 0 },
    elective: { codes: [], units: 0 },
  };
  for (const c of unique) {
    byGroup[c.group].codes.push(c.code);
    byGroup[c.group].units += c.units;
  }

  const sameClass: [string, string][] = [];
  const preclusionMentions: PreclusionMention[] = [];
  for (const c of unique) {
    for (const other of unique) {
      if (other.code === c.code) continue;
      if (c.aliases.includes(other.code) && c.code < other.code) sameClass.push([c.code, other.code]);
      if (c.preclusion && codesIn(c.preclusion).includes(other.code)) {
        preclusionMentions.push({ course: c.code, names: other.code, text: c.preclusion });
      }
    }
  }
  // An alias listed on one side only still counts once.
  for (const c of unique) {
    for (const other of unique) {
      if (
        c.code < other.code &&
        other.aliases.includes(c.code) &&
        !sameClass.some(([a, b]) => a === c.code && b === other.code)
      ) {
        sameClass.push([c.code, other.code]);
      }
    }
  }
  sameClass.sort((x, y) => x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]));

  return {
    courses: unique.length,
    units: unique.reduce((sum, c) => sum + c.units, 0),
    byGroup,
    level4000Electives: unique.filter((c) => c.group === 'elective' && c.level === 4000).map((c) => c.code),
    sameClass,
    preclusionMentions,
  };
}

/**
 * The same counts for the courses marked as taken, for the plan, and for both
 * together. A course in both is added once to the together count. Units for a
 * taken course are the ones the snapshot lists for its code now; a taken code
 * the snapshot does not hold is in none of these counts.
 */
export interface TakenSplit {
  taken: PlanCounts;
  plan: PlanCounts;
  together: PlanCounts;
}

export function takenSplit(taken: readonly Course[], plan: readonly Course[]): TakenSplit {
  return { taken: planCounts(taken), plan: planCounts(plan), together: planCounts([...taken, ...plan]) };
}

/** The plan's codes that are also marked as taken, in plan order. */
export function alsoInPlan(taken: readonly string[], planCodes: readonly string[]): string[] {
  const marked = new Set(taken);
  return planCodes.filter((code) => marked.has(code));
}
