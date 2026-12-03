import {
  BLOCK_DAYS,
  blockTimesAllowed,
  cleanLabel,
  decodePlan,
  decodeTaken,
  encodePlan,
  encodeTaken,
  END_TIMES,
  formatWeeks,
  isCourseCode,
  MAX_TAKEN,
  parseWeeks,
  planIsEmpty,
  EMPTY_PLAN,
  START_TIMES,
  withTakenToggled,
} from '../lib/plan';
import type { Plan } from '../lib/plan';
import { BLOCK_DAYS as FORM_DAYS, END_TIMES as FORM_ENDS, START_TIMES as FORM_STARTS } from '../views/planner/blocks';

describe('the list of courses marked as taken', () => {
  it('reads codes of the known shape, upper case, each once and in order', () => {
    expect(decodeTaken('IT5001,it5004, IT5100A ,IT5001')).toEqual(['IT5001', 'IT5004', 'IT5100A']);
    expect(decodeTaken('')).toEqual([]);
    expect(decodeTaken('IT5001,<script>,CS 5228,IT50011,ABCD5001,,')).toEqual(['IT5001']);
  });

  it('keeps no more than MAX_TAKEN codes from a stored list', () => {
    const long = Array.from({ length: MAX_TAKEN + 5 }, (_, i) => `ZZ${5000 + i}`);
    const read = decodeTaken(long.join(','));
    expect(read).toHaveLength(MAX_TAKEN);
    expect(read).toEqual(long.slice(0, MAX_TAKEN));
  });

  it('writes back what it reads', () => {
    expect(decodeTaken(encodeTaken(['IT5001', 'CS5228']))).toEqual(['IT5001', 'CS5228']);
    expect(encodeTaken([])).toBe('');
  });

  it('adds and removes a code, and refuses a full list or text that is not a code', () => {
    const one = withTakenToggled([], 'IT5001');
    expect(one).toEqual(['IT5001']);
    expect(withTakenToggled(one, 'IT5001')).toEqual([]);
    expect(withTakenToggled(one, 'not a code')).toBe(one);
    const full = Array.from({ length: MAX_TAKEN }, (_, i) => `ZZ${5000 + i}`);
    expect(withTakenToggled(full, 'IT5001')).toBe(full);
    expect(withTakenToggled(full, 'ZZ5000')).toHaveLength(MAX_TAKEN - 1);
  });

  it('knows a course code when it sees one', () => {
    expect(isCourseCode('IT5100A')).toBe(true);
    expect(isCourseCode('CS4248')).toBe(true);
    expect(isCourseCode('it5001')).toBe(false);
    expect(isCourseCode('IT5001,IT5002')).toBe(false);
  });
});

describe('week ranges in a link', () => {
  it('parses ranges and singles, and drops anything outside 1 to 13', () => {
    expect(parseWeeks('1-6,8')).toEqual([1, 2, 3, 4, 5, 6, 8]);
    expect(parseWeeks('12-15,0,x,3')).toEqual([3, 12, 13]);
    expect(parseWeeks('')).toEqual([]);
  });

  it('formats a list back into ranges', () => {
    expect(formatWeeks([1, 2, 3, 4, 5, 6, 8])).toBe('1-6,8');
    expect(formatWeeks([7])).toBe('7');
  });
});

describe('plan links', () => {
  const plan: Plan = {
    courses: ['IT5003', 'CS5228', 'IT5100A'],
    pinned: { 'IT5003|Laboratory': '2A', 'CS5228|Tutorial': '05' },
    skip: ['IT5003|Recitation'],
    blocks: [
      {
        id: 'block-1',
        label: 'Part-time job',
        day: 'Tuesday',
        startTime: '1800',
        endTime: '2000',
        weeks: [1, 2, 3, 4, 5, 6],
      },
    ],
  };

  it('round-trips a full plan', () => {
    expect(decodePlan(encodePlan(plan))).toEqual(plan);
  });

  it('encodes an empty plan as an empty string', () => {
    expect(encodePlan(EMPTY_PLAN)).toBe('');
    expect(planIsEmpty(decodePlan(''))).toBe(true);
  });

  it('normalises and deduplicates course codes', () => {
    expect(decodePlan('c=it5003,IT5003, cs5242 ').courses).toEqual(['IT5003', 'CS5242']);
  });

  it('drops codes that are not course codes', () => {
    expect(decodePlan('c=IT5003,<script>,DROP TABLE,CS52421').courses).toEqual(['IT5003']);
  });

  it('caps the number of courses', () => {
    const many = Array.from({ length: 30 }, (_, i) => `CS5${String(100 + i)}`).join(',');
    expect(decodePlan(`c=${many}`).courses).toHaveLength(12);
  });

  it('ignores pins and skips for courses that are not in the plan', () => {
    const decoded = decodePlan('c=IT5003&p=CS5228|Tutorial|05&s=CS5228|Tutorial');
    expect(decoded.pinned).toEqual({});
    expect(decoded.skip).toEqual([]);
  });

  it('ignores malformed pins', () => {
    expect(decodePlan('c=IT5003&p=IT5003|Laboratory|<b>&p=IT5003&p=IT5003|9lab|1').pinned).toEqual({});
  });

  it('drops busy blocks with bad days, times or weeks', () => {
    const q = new URLSearchParams();
    q.append('b', 'Funday|1800|2000|1-13|x');
    q.append('b', 'Monday|2000|1800|1-13|x');
    q.append('b', 'Monday|6pm|2000|1-13|x');
    q.append('b', 'Monday|1800|2000|20-30|x');
    q.append('b', 'Monday|1800|2000|1-13|ok');
    const blocks = decodePlan(q.toString()).blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ id: 'block-1', label: 'ok', day: 'Monday' });
  });

  it('drops a busy block the Planner form could not have made: Sunday, or a time outside its lists', () => {
    const q = new URLSearchParams();
    q.append('b', 'Sunday|1800|2000|1-13|sun');
    q.append('b', 'Monday|0000|2359|1-13|all day');
    q.append('b', 'Monday|0730|0900|1-13|early');
    q.append('b', 'Monday|2100|2230|1-13|late');
    q.append('b', 'Monday|1815|2000|1-13|quarter');
    q.append('b', 'Saturday|0800|2200|1-13|widest');
    q.append('b', 'Monday|2130|2200|1-13|last');
    expect(decodePlan(q.toString()).blocks.map((b) => b.label)).toEqual(['widest', 'last']);
  });

  it('accepts exactly the days and times the Planner form offers, from one shared list', () => {
    expect(BLOCK_DAYS).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    expect(START_TIMES[0]).toBe('0800');
    expect(START_TIMES[START_TIMES.length - 1]).toBe('2130');
    expect(END_TIMES[0]).toBe('0830');
    expect(END_TIMES[END_TIMES.length - 1]).toBe('2200');
    expect(FORM_DAYS).toBe(BLOCK_DAYS);
    expect(FORM_STARTS).toBe(START_TIMES);
    expect(FORM_ENDS).toBe(END_TIMES);
    for (const day of BLOCK_DAYS) {
      for (const start of START_TIMES) {
        for (const end of END_TIMES) {
          expect(blockTimesAllowed(day, start, end)).toBe(end > start);
        }
      }
    }
  });

  it('cleans a block label and falls back to a default', () => {
    const q = new URLSearchParams();
    q.append('b', `Monday|1800|2000|1|  two\u0000\n words   ${'x'.repeat(80)}`);
    q.append('b', 'Monday|1800|2000|2|');
    const [first, second] = decodePlan(q.toString()).blocks;
    expect(first.label.startsWith('two words x')).toBe(true);
    expect(first.label.length).toBe(40);
    expect(second.label).toBe('Busy');
  });

  it('keeps a label that contains the separator', () => {
    const q = new URLSearchParams();
    q.append('b', 'Friday|0900|1000|1-13|Lab | group B');
    expect(decodePlan(q.toString()).blocks[0].label).toBe('Lab | group B');
  });

  it('cleans a label the same way however often it is cleaned', () => {
    const samples = [
      `${'x'.repeat(39)} tail`,
      `${'x'.repeat(39)}\u{1F600}\u{1F600}`,
      `${'\u{1F600}'.repeat(45)}`,
      `  a\u202Eb\u200Bc\u0007d\uD800e\t\n f  `,
      `${'x'.repeat(38)} \u200B y`,
    ];
    for (const sample of samples) {
      const once = cleanLabel(sample);
      expect(cleanLabel(once)).toBe(once);
      expect(Array.from(once).length).toBeLessThanOrEqual(40);
      expect(once).toBe(once.trim());
      // A label survives a trip through a link unchanged.
      const q = new URLSearchParams();
      q.append('b', `Monday|1800|2000|1|${once}`);
      expect(decodePlan(q.toString()).blocks[0].label).toBe(once || 'Busy');
    }
  });

  it('removes characters that hide or reorder text, and never splits an emoji', () => {
    expect(cleanLabel('a\u202Eb\u200Bc\u0007d\uD800e')).toBe('abcde');
    expect(cleanLabel(`${'x'.repeat(39)}\u{1F600}\u{1F600}`)).toBe(`${'x'.repeat(39)}\u{1F600}`);
  });

  it('keeps a bounded number of pins and skips from a very long link, quickly', () => {
    const types = Array.from(
      { length: 26 * 26 },
      (_, i) => `T${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`,
    );
    const parts = ['c=IT5003'];
    for (let i = 0; i < 60_000; i += 1) {
      const t = types[i % types.length];
      parts.push(`p=IT5003|${t}|1`, `s=IT5003|${t}`);
    }
    const started = performance.now();
    const decoded = decodePlan(parts.join('&'));
    expect(performance.now() - started).toBeLessThan(2000);
    expect(Object.keys(decoded.pinned)).toHaveLength(96);
    expect(decoded.skip).toHaveLength(96);
    expect(new Set(decoded.skip).size).toBe(96);
  });

  it('lets a later pin for the same lesson replace an earlier one', () => {
    expect(decodePlan('c=IT5003&p=IT5003|Laboratory|1&p=IT5003|Laboratory|2').pinned).toEqual({
      'IT5003|Laboratory': '2',
    });
  });

  it('caps the number of busy blocks', () => {
    const q = new URLSearchParams();
    for (let i = 0; i < 20; i += 1) q.append('b', 'Monday|0800|0900|1|x');
    expect(decodePlan(q.toString()).blocks).toHaveLength(8);
  });
});
