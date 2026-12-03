import { SITE } from '../config';
import { dateStamp } from './format';

/**
 * The two notices the site shows by itself, because nobody maintains it: one
 * when the timetable snapshot has stopped being refreshed, and one once the
 * registration it was built for is over. Both are worked out in the reader's
 * browser from the clock, so they appear without a rebuild.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight at the start of an ISO date, Singapore time. */
function sgtStart(iso: string): number {
  return Date.parse(`${iso}T00:00:00+08:00`);
}

export type DataNotice = { kind: 'retired' } | { kind: 'stale'; fetched: string | null } | null;

/**
 * What every page warns about at `now`. Retired wins over stale. A snapshot
 * with no readable date counts as stale, so a broken stamp never reads as fresh.
 */
export function dataNotice(now: number, generatedAt: string): DataNotice {
  if (now >= sgtStart(SITE.retiredFrom)) return { kind: 'retired' };
  const fetched = Date.parse(generatedAt);
  if (Number.isNaN(fetched)) return { kind: 'stale', fetched: null };
  if (now - fetched > SITE.staleAfterDays * DAY_MS) return { kind: 'stale', fetched: dateStamp(generatedAt) };
  return null;
}
