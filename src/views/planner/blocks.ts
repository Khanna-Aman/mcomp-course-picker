import { describeWeeks, shortDay, timeRange } from '../../lib/format';
import {
  BLOCK_DAYS,
  BLOCK_TIMES,
  cleanLabel,
  END_TIMES,
  MAX_BLOCKS,
  MAX_LABEL,
  parseWeeks,
  START_TIMES,
} from '../../lib/plan';
import { TEACHING_WEEKS } from '../../lib/types';
import type { BusyBlock, Day } from '../../lib/types';

/**
 * Busy blocks ("other commitments"): the choices the form offers and the
 * checks a new block must pass. The limits, days and times come from
 * src/lib/plan.ts, which applies the same ones when it reads a plan back, so
 * nothing the form accepts is dropped on the next reload.
 */

export { BLOCK_DAYS, BLOCK_TIMES, END_TIMES, MAX_BLOCKS, MAX_COURSES, MAX_LABEL, START_TIMES } from '../../lib/plan';
export const DEFAULT_LABEL = 'Busy';

export type WeeksChoice = 'all' | 'first-half' | 'second-half' | 'custom';

export const WEEKS_CHOICES: readonly { value: WeeksChoice; label: string }[] = [
  { value: 'all', label: 'Every week' },
  { value: 'first-half', label: 'Weeks 1 to 6' },
  { value: 'second-half', label: 'Weeks 7 to 13' },
  { value: 'custom', label: 'Other weeks' },
];

export interface BlockDraft {
  label: string;
  day: Day;
  startTime: string;
  endTime: string;
  weeksChoice: WeeksChoice;
  /** Typed like "1-6,8". Read only when weeksChoice is "custom". */
  customWeeks: string;
}

export const EMPTY_DRAFT: BlockDraft = {
  label: '',
  day: 'Monday',
  startTime: '1800',
  endTime: '2000',
  weeksChoice: 'all',
  customWeeks: '',
};

export type BlockField = 'label' | 'day' | 'time' | 'weeks' | 'limit';

export type BlockCheck =
  /** `dropped`: what a typed week list held that was not read as teaching weeks, so the page can say it was left out. */
  { ok: true; block: BusyBlock; dropped: string[] } | { ok: false; field: BlockField; message: string };

/**
 * Makes a typed week list forgiving before it is parsed: "1 - 6, 8", "1 to 6 8"
 * and a long dash from a phone keyboard all read as "1-6,8".
 */
export function tidyWeeks(text: string): string {
  return text
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+to\s+/gi, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/[,;\s]+/g, ',')
    .replace(/^,|,$/g, '');
}

/** The teaching weeks a draft covers. Empty when a custom entry names no week from 1 to 13. */
export function draftWeeks(draft: Pick<BlockDraft, 'weeksChoice' | 'customWeeks'>): number[] {
  switch (draft.weeksChoice) {
    case 'all':
      return [...TEACHING_WEEKS];
    case 'first-half':
      return [1, 2, 3, 4, 5, 6];
    case 'second-half':
      return [7, 8, 9, 10, 11, 12, 13];
    default:
      return parseWeeks(tidyWeeks(draft.customWeeks));
  }
}

/**
 * What a typed week list holds that is not read as teaching weeks 1 to 13: a
 * part that does not parse or a range written high to low, as typed, and the
 * out-of-range end of a range: "0-14, x, 5-3" gives ["0", "14", "x", "5-3"].
 * Empty when every part is a teaching week or a range of them.
 */
export function droppedWeeks(text: string): string[] {
  const out: string[] = [];
  const span = (from: number, to: number) => (from === to ? `${from}` : `${from}-${to}`);
  for (const part of tidyWeeks(text).split(',')) {
    if (part === '') continue;
    const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part);
    const from = m ? Number(m[1]) : NaN;
    const to = m && m[2] !== undefined ? Number(m[2]) : from;
    if (!m || from > to) {
      out.push(part);
      continue;
    }
    if (from < 1) out.push(span(from, Math.min(to, 0)));
    if (to > 13) out.push(span(Math.max(from, 14), to));
  }
  return [...new Set(out)];
}

/** The first "block-N" id no block in the plan uses. */
export function nextBlockId(blocks: readonly Pick<BusyBlock, 'id'>[]): string {
  const used = new Set(blocks.map((b) => b.id));
  let n = 1;
  while (used.has(`block-${n}`)) n += 1;
  return `block-${n}`;
}

/** The end time to keep when the start changes: unchanged if still later, otherwise one hour after the start. */
export function endAfter(startTime: string, endTime: string): string {
  if (endTime > startTime) return endTime;
  const at = BLOCK_TIMES.indexOf(startTime);
  if (at === -1) return END_TIMES[END_TIMES.length - 1];
  return BLOCK_TIMES[Math.min(at + 2, BLOCK_TIMES.length - 1)];
}

/** Checks a draft against the plan's limits and turns it into a block with a fresh id. */
export function validateBlock(draft: BlockDraft, existing: readonly BusyBlock[]): BlockCheck {
  if (existing.length >= MAX_BLOCKS) {
    return {
      ok: false,
      field: 'limit',
      message: `This planner holds up to ${MAX_BLOCKS} blocks. Remove one to add another.`,
    };
  }
  if (Array.from(draft.label.trim()).length > MAX_LABEL) {
    return { ok: false, field: 'label', message: `Keep the label to ${MAX_LABEL} characters or fewer.` };
  }
  if (!BLOCK_DAYS.includes(draft.day)) {
    return { ok: false, field: 'day', message: 'Choose a day from Monday to Saturday.' };
  }
  if (!START_TIMES.includes(draft.startTime) || !END_TIMES.includes(draft.endTime)) {
    return { ok: false, field: 'time', message: 'Choose a start and an end time from the lists.' };
  }
  if (draft.endTime <= draft.startTime) {
    return { ok: false, field: 'time', message: 'The end time must be after the start time.' };
  }
  const weeks = draftWeeks(draft);
  if (weeks.length === 0) {
    return {
      ok: false,
      field: 'weeks',
      message: 'No teaching week from 1 to 13 could be read from that entry. Type weeks like 1-6,8.',
    };
  }
  return {
    ok: true,
    block: {
      id: nextBlockId(existing),
      label: cleanLabel(draft.label) || DEFAULT_LABEL,
      day: draft.day,
      startTime: draft.startTime,
      endTime: draft.endTime,
      weeks,
    },
    dropped: draft.weeksChoice === 'custom' ? droppedWeeks(draft.customWeeks) : [],
  };
}

/** "Tue 1800 to 2000, weeks 1 to 6". */
export function describeBlock(block: BusyBlock): string {
  return `${shortDay(block.day)} ${timeRange(block.startTime, block.endTime)}, ${describeWeeks(block.weeks)}`;
}
