import { maskToWeeks, toMinutes } from '../../lib/clash';
import type { Conflict } from '../../lib/clash';
import { DAYS, TEACHING_WEEKS } from '../../lib/types';
import type { BusyBlock, CourseGroup, Day } from '../../lib/types';
import type { ChosenClass } from './classes';

/**
 * Layout of the week view: which lessons meet in one teaching week, which of
 * them clash, the time axis, and how overlapping lessons share a day column so
 * that both stay visible. Pure functions; the components only draw the result.
 */

export interface TimetableItem {
  /** Unique within a plan; the same text identifies the lesson inside a Conflict. */
  id: string;
  kind: 'course' | 'block';
  /** Course code, or the label of a busy block. */
  title: string;
  /** Empty for a busy block. */
  lessonType: string;
  /** The classes that meet at this time. Empty for a busy block. */
  classNos: string[];
  group: CourseGroup | 'busy';
  /** Index into DAYS. */
  day: number;
  /** Minutes from midnight. */
  start: number;
  end: number;
  /** Teaching weeks in which it meets. */
  weeks: number[];
  /** True when NUSMods gave no week list and every week was assumed. */
  approximate: boolean;
}

export interface WeekItem extends TimetableItem {
  /** True when it overlaps another item in the chosen week. */
  clash: boolean;
}

export interface PlacedItem {
  item: WeekItem;
  /** Zero-based column inside its group of overlapping items. */
  column: number;
  /** How many columns that group needs. */
  columns: number;
}

interface SlotLike {
  kind: 'course' | 'block';
  owner: string;
  lessonType: string;
  classNo: string;
  day: number;
  start: number;
  end: number;
}

/** Identifies one lesson or block the same way in the assignment and in a Conflict. */
export function slotKey(s: SlotLike): string {
  return [s.kind, s.owner, s.lessonType, s.classNo, s.day, s.start, s.end].join('|');
}

/** 1110 minutes becomes "1830". */
export function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h < 10 ? '0' : ''}${h}${m < 10 ? '0' : ''}${m}`;
}

/**
 * A short tag for a lesson on a date the calendar lists: the calendar's name
 * for the date up to its first comma, so "Public holiday, the Monday after
 * Chinese New Year" becomes "Public holiday" and "Good Friday" stays whole.
 */
export function holidayTag(name: string): string {
  return name.split(',')[0].trim() || name;
}

/** Every lesson of the chosen classes and every busy block, for the whole semester. */
export function timetableItems(
  chosen: readonly ChosenClass[],
  groupOf: (code: string) => CourseGroup,
  blocks: readonly BusyBlock[],
): TimetableItem[] {
  const items: TimetableItem[] = [];
  const seen = new Set<string>();
  const push = (item: TimetableItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };
  for (const c of chosen) {
    for (const s of c.slots) {
      push({
        id: slotKey(s),
        kind: 'course',
        title: c.code,
        lessonType: c.lessonType,
        classNos: c.classNos,
        group: groupOf(c.code),
        day: s.day,
        start: s.start,
        end: s.end,
        weeks: maskToWeeks(s.mask),
        approximate: s.approximate,
      });
    }
  }
  for (const b of blocks) {
    const day = DAYS.indexOf(b.day);
    const start = toMinutes(b.startTime);
    const end = toMinutes(b.endTime);
    push({
      id: slotKey({ kind: 'block', owner: b.id, lessonType: 'Busy', classNo: '', day, start, end }),
      kind: 'block',
      title: b.label,
      lessonType: '',
      classNos: [],
      group: 'busy',
      day,
      start,
      end,
      weeks: b.weeks.filter((w) => Number.isInteger(w) && w >= 1 && w <= 13),
      approximate: false,
    });
  }
  return items;
}

/** Teaching weeks in which at least one overlap happens, in order. */
export function clashWeeks(conflicts: readonly Conflict[]): number[] {
  const weeks = new Set<number>();
  for (const c of conflicts) for (const w of c.weeks) weeks.add(w);
  return [...weeks].sort((a, b) => a - b);
}

function inTimeOrder(a: TimetableItem, b: TimetableItem): number {
  return a.day - b.day || a.start - b.start || b.end - a.end || a.id.localeCompare(b.id);
}

/** The items that meet in one teaching week, in day and time order, with the clashing ones marked. */
export function itemsInWeek(
  items: readonly TimetableItem[],
  week: number,
  conflicts: readonly Conflict[] = [],
): WeekItem[] {
  const clashing = new Set<string>();
  for (const c of conflicts) {
    if (!c.weeks.includes(week)) continue;
    clashing.add(slotKey(c.a));
    clashing.add(slotKey(c.b));
  }
  return items
    .filter((item) => item.weeks.includes(week))
    .map((item) => ({ ...item, clash: clashing.has(item.id) }))
    .sort(inTimeOrder);
}

/** The time axis: the earliest start and the latest end over the whole semester, rounded out to the hour. */
export function axisBounds(items: readonly TimetableItem[]): { start: number; end: number } | null {
  if (items.length === 0) return null;
  const start = Math.floor(Math.min(...items.map((i) => i.start)) / 60) * 60;
  const end = Math.ceil(Math.max(...items.map((i) => i.end)) / 60) * 60;
  return { start, end: Math.max(end, start + 60) };
}

/** Monday to Saturday, plus Sunday only when something falls on it. */
export function visibleDays(items: readonly TimetableItem[]): Day[] {
  const sunday = DAYS.indexOf('Sunday');
  return items.some((i) => i.day === sunday) ? [...DAYS] : DAYS.slice(0, 6);
}

/**
 * Columns for the items of one day in one week. Items that overlap in time sit
 * side by side; an item takes the first column that is free when it starts.
 */
export function placeDay(items: readonly WeekItem[]): PlacedItem[] {
  const sorted = [...items].sort(inTimeOrder);
  const placed: PlacedItem[] = [];
  let cluster: PlacedItem[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -Infinity;
  const close = () => {
    for (const p of cluster) p.columns = columnEnds.length;
    placed.push(...cluster);
    cluster = [];
    columnEnds = [];
  };
  for (const item of sorted) {
    if (cluster.length > 0 && item.start >= clusterEnd) close();
    let column = columnEnds.findIndex((end) => end <= item.start);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = item.end;
    clusterEnd = Math.max(clusterEnd, item.end);
    cluster.push({ item, column, columns: 1 });
  }
  close();
  return placed;
}

/**
 * How many side-by-side columns each day needs, taking the busiest of the
 * thirteen teaching weeks, so the grid keeps its shape as the week changes.
 */
export function dayColumns(items: readonly TimetableItem[], days: readonly Day[]): number[] {
  return days.map((day) => {
    const index = DAYS.indexOf(day);
    let most = 1;
    for (const week of TEACHING_WEEKS) {
      const inDay = itemsInWeek(items, week).filter((i) => i.day === index);
      for (const p of placeDay(inDay)) most = Math.max(most, p.columns);
    }
    return most;
  });
}

/**
 * Where an item sits among the `available` columns of its day: groups that
 * need fewer columns than the day has are stretched to fill it.
 */
export function columnSpan(column: number, columns: number, available: number): { offset: number; span: number } {
  const each = Math.max(1, Math.floor(available / Math.max(1, columns)));
  const offset = column * each;
  const last = column >= columns - 1;
  return { offset, span: last ? Math.max(1, available - offset) : each };
}

/**
 * The row lines of the grid: every hour mark on the axis plus every start and
 * end that falls inside it, so a lesson that starts at a quarter past still
 * gets a row of its own.
 */
export function rowBoundaries(axis: { start: number; end: number }, items: readonly TimetableItem[]): number[] {
  const marks = new Set<number>();
  for (let t = axis.start; t <= axis.end; t += 60) marks.add(t);
  for (const item of items) {
    for (const t of [item.start, item.end]) if (t > axis.start && t < axis.end) marks.add(t);
  }
  return [...marks].sort((a, b) => a - b);
}

/** The first and last row line of an item (zero-based indexes into the boundaries). An item always covers one row or more. */
export function rowsOf(
  boundaries: readonly number[],
  item: { start: number; end: number },
): { from: number; to: number } {
  const last = boundaries.length - 1;
  let from = boundaries.findIndex((t) => t >= item.start);
  if (from === -1) from = Math.max(0, last - 1);
  from = Math.min(from, Math.max(0, last - 1));
  let to = boundaries.findIndex((t) => t >= item.end);
  if (to === -1) to = last;
  return { from, to: Math.max(to, from + 1) };
}
