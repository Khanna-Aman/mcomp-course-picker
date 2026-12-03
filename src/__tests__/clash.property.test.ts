import { check, lessonGroups, overlap } from '../lib/clash';
import type { Slot } from '../lib/clash';
import { DAYS } from '../lib/types';
import type { BusyBlock, Course, Day, Lesson } from '../lib/types';
import { course } from './fixtures';

/**
 * Differential test: the search in check() against a brute-force enumeration
 * of every possible choice of classes, on a few thousand small random
 * timetables. The generator is seeded, so a failure reproduces exactly.
 */

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const TEST_DAYS: Day[] = ['Monday', 'Tuesday'];
const STARTS = ['0900', '1000', '1100', '1800'];
const ENDS: Record<string, string[]> = {
  '0900': ['1000', '1100', '1200'],
  '1000': ['1100', '1200'],
  '1100': ['1200', '1300'],
  '1800': ['2000', '2100'],
};

function pick<T>(next: () => number, items: readonly T[]): T {
  return items[Math.floor(next() * items.length)];
}

function randomWeeks(next: () => number): number[] {
  const kind = next();
  if (kind < 0.4) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  if (kind < 0.6) return [1, 2, 3, 4, 5, 6, 7];
  if (kind < 0.8) return [7, 8, 9, 10, 11, 12, 13];
  return [1, 3, 5, 7, 9, 11, 13].filter(() => next() < 0.7);
}

function randomLesson(next: () => number, lessonType: string, classNo: string): Lesson {
  const startTime = pick(next, STARTS);
  return {
    lessonType,
    classNo,
    day: pick(next, TEST_DAYS),
    startTime,
    endTime: pick(next, ENDS[startTime]),
    weeks: randomWeeks(next),
    venue: '',
    size: null,
  };
}

function randomCourse(next: () => number, index: number): Course {
  const lessons: Lesson[] = [];
  const types = next() < 0.5 ? ['Lecture'] : ['Lecture', 'Tutorial'];
  for (const lessonType of types) {
    const classes = 1 + Math.floor(next() * 3);
    for (let c = 1; c <= classes; c += 1) {
      const perClass = next() < 0.8 ? 1 : 2;
      for (let k = 0; k < perClass; k += 1) lessons.push(randomLesson(next, lessonType, String(c)));
    }
  }
  return course(`ZZ50${String(index).padStart(2, '0')}`, lessons);
}

function randomBlock(next: () => number, index: number): BusyBlock {
  const l = randomLesson(next, 'Busy', '');
  return {
    id: `b${index}`,
    label: 'Busy',
    day: l.day,
    startTime: l.startTime,
    endTime: l.endTime,
    weeks: l.weeks as number[],
  };
}

function blockSlots(blocks: BusyBlock[]): Slot[] {
  return blocks.map((b) => ({
    owner: b.id,
    kind: 'block' as const,
    lessonType: 'Busy',
    classNo: '',
    day: DAYS.indexOf(b.day),
    start: Number(b.startTime.slice(0, 2)) * 60 + Number(b.startTime.slice(2)),
    end: Number(b.endTime.slice(0, 2)) * 60 + Number(b.endTime.slice(2)),
    mask: b.weeks.reduce((m, w) => m | (1 << w), 0),
    approximate: false,
    label: b.label,
  }));
}

function bits(mask: number): number {
  let n = 0;
  for (let w = 1; w <= 13; w += 1) if (mask & (1 << w)) n += 1;
  return n;
}

interface Cost {
  /** Overlapping pairs of lessons. */
  pairs: number;
  /** Teaching weeks lost across those pairs. */
  weeks: number;
}

/** Cost of one complete choice. Lessons of one class never count against each other, nor do two blocks. */
function costOf(slots: Slot[]): Cost {
  const cost: Cost = { pairs: 0, weeks: 0 };
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const a = slots[i];
      const b = slots[j];
      if (a.kind === 'block' && b.kind === 'block') continue;
      if (a.kind === 'course' && b.kind === 'course' && a.owner === b.owner && a.lessonType === b.lessonType) continue;
      const common = overlap(a, b);
      if (common) {
        cost.pairs += 1;
        cost.weeks += bits(common);
      }
    }
  }
  return cost;
}

/** The best cost over every possible choice: fewest overlapping pairs, then fewest clashing weeks. */
function bruteForceMinimum(courses: Course[], blocks: BusyBlock[]): Cost {
  const groups = courses.flatMap((c) => lessonGroups(c, 2));
  const fixed = blockSlots(blocks);
  let best: Cost = { pairs: Infinity, weeks: Infinity };
  const walk = (i: number, chosen: Slot[]) => {
    if (i === groups.length) {
      const cost = costOf([...fixed, ...chosen]);
      if (cost.pairs < best.pairs || (cost.pairs === best.pairs && cost.weeks < best.weeks)) best = cost;
      return;
    }
    for (const option of groups[i].options) walk(i + 1, [...chosen, ...option.slots]);
  };
  walk(0, []);
  return best;
}

describe('check agrees with brute force', () => {
  it('on 3,000 random timetables', () => {
    const next = rng(20261203);
    let fitting = 0;
    let tied = 0;
    for (let round = 0; round < 3000; round += 1) {
      const courses = Array.from({ length: 2 + Math.floor(next() * 3) }, (_, i) => randomCourse(next, i));
      const blocks = Array.from({ length: Math.floor(next() * 3) }, (_, i) => randomBlock(next, i));
      const expected = bruteForceMinimum(courses, blocks);
      const got = check({ semester: 2, courses, blocks });
      const where = `round ${round}`;
      expect(got.searchComplete, where).toBe(true);
      expect(got.fits, where).toBe(expected.pairs === 0);
      expect(got.conflicts.length, where).toBe(expected.pairs);
      expect(
        got.conflicts.reduce((sum, c) => sum + c.weeks.length, 0),
        where,
      ).toBe(expected.weeks);
      if (got.fits) fitting += 1;
      if (expected.pairs > 0) tied += 1;
    }
    expect(tied).toBeGreaterThan(300);
    // The generator must exercise both outcomes, or the test proves nothing.
    expect(fitting).toBeGreaterThan(300);
    expect(fitting).toBeLessThan(2700);
  });
});
