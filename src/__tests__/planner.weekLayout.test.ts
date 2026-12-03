import { check } from '../lib/clash';
import type { BusyBlock, Course } from '../lib/types';
import { chosenClasses } from '../views/planner/classes';
import {
  axisBounds,
  clashWeeks,
  columnSpan,
  dayColumns,
  hhmm,
  itemsInWeek,
  placeDay,
  rowBoundaries,
  rowsOf,
  timetableItems,
  visibleDays,
} from '../views/planner/weekLayout';
import type { TimetableItem, WeekItem } from '../views/planner/weekLayout';
import { ALL_WEEKS, course, lesson } from './fixtures';

function build(courses: Course[], blocks: BusyBlock[] = []) {
  const result = check({ semester: 2, courses, blocks });
  const chosen = chosenClasses(courses, 2, result.assignment);
  const items = timetableItems(chosen, () => 'elective', blocks);
  return { result, items };
}

function item(id: string, start: number, end: number, day = 0): WeekItem {
  return {
    id,
    kind: 'course',
    title: id,
    lessonType: 'Lecture',
    classNos: ['1'],
    group: 'elective',
    day,
    start,
    end,
    weeks: ALL_WEEKS,
    approximate: false,
    clash: false,
  };
}

const firstHalf = course('FT5101', [lesson('Lecture', '1', 'Thursday', '1830', '2030', [1, 2, 3, 4, 5, 6])]);
const secondHalf = course('FT5102', [lesson('Lecture', '1', 'Thursday', '1830', '2030', [7, 8, 9, 10, 11, 12, 13])]);
const allTerm = course('FT5103', [lesson('Lecture', '1', 'Thursday', '1900', '2100')]);
const job: BusyBlock = { id: 'block-1', label: 'Job', day: 'Tuesday', startTime: '0900', endTime: '1230', weeks: [2] };

describe('hhmm', () => {
  it('writes minutes as a 24-hour time', () => {
    expect(hhmm(1110)).toBe('1830');
    expect(hhmm(8 * 60)).toBe('0800');
    expect(hhmm(9 * 60 + 5)).toBe('0905');
  });
});

describe('itemsInWeek', () => {
  it('keeps only the lessons that meet in the chosen week', () => {
    const { items } = build([firstHalf, secondHalf]);
    expect(itemsInWeek(items, 3).map((i) => i.title)).toEqual(['FT5101']);
    expect(itemsInWeek(items, 7).map((i) => i.title)).toEqual(['FT5102']);
  });

  it('lets two half-semester courses share an evening without a clash', () => {
    const { result, items } = build([firstHalf, secondHalf]);
    expect(result.fits).toBe(true);
    expect(itemsInWeek(items, 6, result.conflicts).every((i) => !i.clash)).toBe(true);
  });

  it('marks both sides of an overlap, only in the weeks they share', () => {
    const { result, items } = build([firstHalf, allTerm]);
    expect(clashWeeks(result.conflicts)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(itemsInWeek(items, 2, result.conflicts).map((i) => [i.title, i.clash])).toEqual([
      ['FT5101', true],
      ['FT5103', true],
    ]);
    expect(itemsInWeek(items, 9, result.conflicts).map((i) => [i.title, i.clash])).toEqual([['FT5103', false]]);
  });

  it('includes busy blocks in their weeks and marks a clash with one', () => {
    const tuesday = course('FT5104', [lesson('Tutorial', '1', 'Tuesday', '1200', '1300')]);
    const { result, items } = build([tuesday], [job]);
    const week2 = itemsInWeek(items, 2, result.conflicts);
    expect(week2.map((i) => [i.kind, i.title, i.clash])).toEqual([
      ['block', 'Job', true],
      ['course', 'FT5104', true],
    ]);
    expect(itemsInWeek(items, 3, result.conflicts).map((i) => [i.title, i.clash])).toEqual([['FT5104', false]]);
  });

  it('orders a week by day and then by start time', () => {
    const early = course('FT5105', [lesson('Lecture', '1', 'Monday', '0800', '1000')]);
    const { items } = build([allTerm, early]);
    expect(itemsInWeek(items, 1).map((i) => i.title)).toEqual(['FT5105', 'FT5103']);
  });

  it('shows a lesson with no week list in every week and keeps it marked as assumed', () => {
    const dated = course('FT5106', [lesson('Lecture', '1', 'Monday', '1000', '1200', { start: 'a', end: 'b' })]);
    const { items } = build([dated]);
    expect(items[0].approximate).toBe(true);
    expect(itemsInWeek(items, 13)).toHaveLength(1);
  });
});

describe('axisBounds', () => {
  it('rounds the earliest start down and the latest end up to the hour, over the whole semester', () => {
    const { items } = build([firstHalf], [job]);
    expect(axisBounds(items)).toEqual({ start: 9 * 60, end: 21 * 60 });
  });

  it('is null when there is nothing to draw', () => {
    expect(axisBounds([])).toBeNull();
  });

  it('always spans one hour or more', () => {
    expect(axisBounds([item('a', 600, 600)])).toEqual({ start: 600, end: 660 });
  });
});

describe('visibleDays', () => {
  it('shows Monday to Saturday, and Sunday only when something falls on it', () => {
    const { items } = build([firstHalf]);
    expect(visibleDays(items)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    const sunday: BusyBlock = { ...job, id: 'block-2', day: 'Sunday' };
    expect(visibleDays(build([firstHalf], [sunday]).items)).toHaveLength(7);
  });
});

describe('placeDay', () => {
  it('gives lessons that do not overlap one column each', () => {
    const placed = placeDay([item('a', 600, 720), item('b', 720, 780)]);
    expect(placed.map((p) => [p.item.id, p.column, p.columns])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
    ]);
  });

  it('puts overlapping lessons side by side so both stay visible', () => {
    const placed = placeDay([item('a', 1110, 1230), item('b', 1140, 1260)]);
    expect(placed.map((p) => [p.item.id, p.column, p.columns])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
    ]);
  });

  it('uses three columns for three lessons at the same time', () => {
    const placed = placeDay([item('a', 1110, 1230), item('b', 1110, 1230), item('c', 1110, 1290)]);
    expect(placed.map((p) => p.columns)).toEqual([3, 3, 3]);
    expect(new Set(placed.map((p) => p.column))).toEqual(new Set([0, 1, 2]));
  });

  it('reuses a column once the lesson in it has ended', () => {
    const placed = placeDay([item('long', 600, 780), item('first', 600, 660), item('second', 660, 720)]);
    const column = Object.fromEntries(placed.map((p) => [p.item.id, p.column]));
    expect(column).toEqual({ long: 0, first: 1, second: 1 });
    expect(placed.every((p) => p.columns === 2)).toBe(true);
  });

  it('starts a new group after a gap, so one busy hour does not narrow the whole day', () => {
    const placed = placeDay([item('a', 600, 660), item('b', 600, 660), item('c', 900, 960)]);
    expect(placed.find((p) => p.item.id === 'c')).toMatchObject({ column: 0, columns: 1 });
  });
});

describe('dayColumns and columnSpan', () => {
  it('sizes each day for its busiest week', () => {
    const { items } = build([firstHalf, allTerm]);
    const days = visibleDays(items);
    expect(dayColumns(items, days)).toEqual([1, 1, 1, 2, 1, 1]);
  });

  it('stretches a lone lesson across every column of its day', () => {
    expect(columnSpan(0, 1, 3)).toEqual({ offset: 0, span: 3 });
  });

  it('splits the day evenly and gives the last column the remainder', () => {
    expect(columnSpan(0, 2, 4)).toEqual({ offset: 0, span: 2 });
    expect(columnSpan(1, 2, 4)).toEqual({ offset: 2, span: 2 });
    expect(columnSpan(0, 2, 3)).toEqual({ offset: 0, span: 1 });
    expect(columnSpan(1, 2, 3)).toEqual({ offset: 1, span: 2 });
  });
});

describe('rowBoundaries and rowsOf', () => {
  const axis = { start: 18 * 60, end: 22 * 60 };
  const items: TimetableItem[] = [item('lecture', 1110, 1230), item('tutorial', 1230, 1290)];

  it('has a line at every hour and at every start and end inside the axis', () => {
    expect(rowBoundaries(axis, items).map(hhmm)).toEqual([
      '1800',
      '1830',
      '1900',
      '2000',
      '2030',
      '2100',
      '2130',
      '2200',
    ]);
  });

  it('places a lesson between its own start and end lines', () => {
    const lines = rowBoundaries(axis, items);
    expect(rowsOf(lines, items[0])).toEqual({ from: 1, to: 4 });
    expect(rowsOf(lines, items[1])).toEqual({ from: 4, to: 6 });
  });

  it('gives a lesson at a quarter past its own row', () => {
    const odd = [item('odd', 18 * 60 + 15, 19 * 60)];
    const lines = rowBoundaries(axis, odd);
    expect(lines.map(hhmm).slice(0, 3)).toEqual(['1800', '1815', '1900']);
    expect(rowsOf(lines, odd[0])).toEqual({ from: 1, to: 2 });
  });

  it('never gives a lesson fewer than one row, even with a bad end time', () => {
    const lines = rowBoundaries(axis, []);
    expect(rowsOf(lines, { start: 1200, end: 1200 })).toEqual({ from: 2, to: 3 });
    expect(rowsOf(lines, { start: 2000, end: 2100 })).toEqual({ from: 3, to: 4 });
  });
});
