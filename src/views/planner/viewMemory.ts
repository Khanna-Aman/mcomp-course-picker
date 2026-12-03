import type { FitFilters } from './fitRows';

/**
 * What the reader was looking at on the Planner: the teaching week and the
 * filters of the list of other courses with no clash. Opening a course card
 * unmounts the Planner, and without this the week and the filters would be
 * back at their defaults on the way back. The Find by topic page keeps its
 * own "Show them" choice here too, for the same reason. Kept in memory for
 * this visit only: nothing is written to storage and a reload starts fresh.
 */

export interface FitMemory {
  query: string;
  group: FitFilters['group'];
  level: FitFilters['level'];
  /** Null until the reader touches the "only courses with no clash" box. */
  onlyFit: boolean | null;
  /** True after the reader asks to see the courses they marked as taken in the list. */
  showTaken: boolean;
}

export interface ViewMemory {
  /** Null until the reader picks a week. */
  week: number | null;
  fit: FitMemory;
  /** True after the reader asks to see the courses they marked as taken in the ranked list on Find by topic. */
  rankTaken: boolean;
}

const FRESH: ViewMemory = {
  week: null,
  fit: { query: '', group: 'all', level: 'all', onlyFit: null, showTaken: false },
  rankTaken: false,
};

let memory: ViewMemory = FRESH;

export function recall(): ViewMemory {
  return memory;
}

export function rememberWeek(week: number): void {
  memory = { ...memory, week };
}

export function rememberFit(patch: Partial<FitMemory>): void {
  memory = { ...memory, fit: { ...memory.fit, ...patch } };
}

export function rememberRankTaken(show: boolean): void {
  memory = { ...memory, rankTaken: show };
}

/** Back to the defaults: used when the plan is cleared, and between tests. */
export function forget(): void {
  memory = FRESH;
}
