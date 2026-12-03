import type { FitFilters } from './fitRows';

/**
 * What the reader was looking at on the Planner: the teaching week and the
 * filters of the "what still fits" list. Opening a course card unmounts the
 * Planner, and without this the week and the filters would be back at their
 * defaults on the way back. Kept in memory for this visit only: nothing is
 * written to storage and a reload starts fresh.
 */

export interface FitMemory {
  query: string;
  group: FitFilters['group'];
  level: FitFilters['level'];
  /** Null until the reader touches the "only show courses that fit" box. */
  onlyFit: boolean | null;
}

export interface ViewMemory {
  /** Null until the reader picks a week. */
  week: number | null;
  fit: FitMemory;
}

const FRESH: ViewMemory = { week: null, fit: { query: '', group: 'all', level: 'all', onlyFit: null } };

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

/** Back to the defaults: used when the plan is cleared, and between tests. */
export function forget(): void {
  memory = FRESH;
}
