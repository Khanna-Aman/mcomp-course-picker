import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Card, Topic } from '../lib/cards';
import { check } from '../lib/clash';
import type { Selection } from '../lib/clash';
import { fitOf } from '../lib/fit';
import type { Fit } from '../lib/fit';
import {
  buildRow,
  clashPairs,
  DEFAULT_FILTERS,
  eveningOnly,
  filtersChanged,
  joinList,
  matches,
  meetParts,
  ownClashNote,
  searchWords,
  sortRows,
  textMatches,
  timetable,
  usedTopics,
  wantedCode,
  withPlanClashes,
  workloadRows,
} from '../views/courses/logic';
import type { Filters } from '../views/courses/logic';
import { course, lesson } from './fixtures';

const card = (code: string, extra: Partial<Card> = {}): Card => ({ code, topics: [], ...extra });

const offering = (lessons: ReturnType<typeof lesson>[]) => course('AA5001', lessons).offerings[0];

describe('timetable', () => {
  it('puts lectures first and merges classes that meet at the same time', () => {
    const rows = timetable(
      offering([
        lesson('Tutorial', '2', 'Thursday', '1000', '1100'),
        lesson('Tutorial', '1', 'Thursday', '1000', '1100'),
        lesson('Tutorial', '3', 'Friday', '1400', '1500'),
        lesson('Laboratory', '1', 'Monday', '0900', '1100', [3, 4, 5]),
        lesson('Lecture', '1', 'Monday', '1830', '2030'),
      ]),
    );
    expect(rows.map((r) => r.lessonType)).toEqual(['Lecture', 'Laboratory', 'Tutorial']);
    expect(rows[2].classes.map((c) => c.classNos)).toEqual([['1', '2'], ['3']]);
    expect(rows[2].classes[0].times).toEqual(['Thu 1000 to 1100, every week']);
    expect(rows[1].classes[0].times).toEqual(['Mon 0900 to 1100, weeks 3 to 5']);
  });

  it('keeps a class that meets twice a week apart from two classes to pick from', () => {
    const twice = timetable(
      offering([lesson('Lecture', '1', 'Wednesday', '1000', '1200'), lesson('Lecture', '1', 'Monday', '1000', '1200')]),
    );
    expect(twice[0].classes).toHaveLength(1);
    expect(twice[0].classes[0].times).toEqual(['Mon 1000 to 1200, every week', 'Wed 1000 to 1200, every week']);

    const either = timetable(
      offering([lesson('Lecture', '2', 'Wednesday', '1000', '1200'), lesson('Lecture', '1', 'Monday', '1000', '1200')]),
    );
    expect(either[0].classes.map((c) => c.classNos)).toEqual([['1'], ['2']]);
  });

  it('orders classes by when they meet and returns nothing for an empty timetable', () => {
    const rows = timetable(
      offering([lesson('Tutorial', '1', 'Friday', '0900', '1000'), lesson('Tutorial', '10', 'Monday', '0900', '1000')]),
    );
    expect(rows[0].classes.map((c) => c.classNos[0])).toEqual(['10', '1']);
    expect(timetable(offering([]))).toEqual([]);
  });
});

describe('meetParts', () => {
  it('lists one class in full, two as alternatives and more as a count', () => {
    const parts = meetParts(
      offering([
        lesson('Lecture', '1', 'Monday', '1830', '2030'),
        lesson('Recitation', '1', 'Tuesday', '0900', '1000'),
        lesson('Recitation', '2', 'Tuesday', '1100', '1200'),
        lesson('Tutorial', '1', 'Wednesday', '0900', '1000'),
        lesson('Tutorial', '2', 'Wednesday', '1000', '1100'),
        lesson('Tutorial', '3', 'Wednesday', '1100', '1200'),
      ]),
    );
    expect(parts).toEqual([
      { lessonType: 'Lecture', text: 'Mon 1830 to 2030, every week' },
      { lessonType: 'Recitation', text: 'Tue 0900 to 1000, every week or Tue 1100 to 1200, every week' },
      { lessonType: 'Tutorial', text: '3 class times to choose from' },
    ]);
  });

  it('joins the two meetings of one class with "and"', () => {
    const parts = meetParts(
      offering([lesson('Lecture', '1', 'Monday', '1000', '1200'), lesson('Lecture', '1', 'Wednesday', '1000', '1200')]),
    );
    expect(parts[0].text).toBe('Mon 1000 to 1200, every week and Wed 1000 to 1200, every week');
  });
});

describe('eveningOnly', () => {
  it('looks at lectures only when the course has one', () => {
    expect(
      eveningOnly(
        offering([
          lesson('Lecture', '1', 'Monday', '1830', '2030'),
          lesson('Tutorial', '1', 'Tuesday', '0900', '1000'),
        ]),
      ),
    ).toBe(true);
    expect(
      eveningOnly(
        offering([
          lesson('Lecture', '1', 'Monday', '1000', '1200'),
          lesson('Tutorial', '1', 'Tuesday', '1900', '2000'),
        ]),
      ),
    ).toBe(false);
  });

  it('accepts a course when one of its lecture classes is in the evening', () => {
    expect(
      eveningOnly(
        offering([lesson('Lecture', '1', 'Monday', '1000', '1200'), lesson('Lecture', '2', 'Tuesday', '1800', '2000')]),
      ),
    ).toBe(true);
  });

  it('rejects a lecture class that also meets in the day', () => {
    expect(
      eveningOnly(
        offering([
          lesson('Lecture', '1', 'Monday', '1830', '2030'),
          lesson('Lecture', '1', 'Wednesday', '1000', '1200'),
        ]),
      ),
    ).toBe(false);
  });

  it('judges every lesson type when there is no lecture, and says no to an empty timetable', () => {
    expect(
      eveningOnly(
        offering([
          lesson('Seminar-Style Module Class', '1', 'Monday', '1830', '2130'),
          lesson('Tutorial', '1', 'Tuesday', '1800', '1900'),
        ]),
      ),
    ).toBe(true);
    expect(
      eveningOnly(
        offering([
          lesson('Seminar-Style Module Class', '1', 'Monday', '1830', '2130'),
          lesson('Tutorial', '1', 'Tuesday', '1700', '1800'),
        ]),
      ),
    ).toBe(false);
    expect(eveningOnly(offering([]))).toBe(false);
  });
});

describe('workloadRows', () => {
  it('labels the five numbers and refuses any other shape', () => {
    expect(workloadRows([2, 0, 2, 3, 3])).toEqual([
      { label: 'Lecture', hours: 2 },
      { label: 'Tutorial', hours: 0 },
      { label: 'Laboratory', hours: 2 },
      { label: 'Project', hours: 3 },
      { label: 'Preparation', hours: 3 },
    ]);
    expect(workloadRows(null)).toBeNull();
    expect(workloadRows([2, 0, 2])).toBeNull();
    expect(workloadRows([2, 0, 2, 3, Number.NaN])).toBeNull();
  });
});

describe('filtering and sorting', () => {
  const cards = new Map([
    ['CS5001', card('CS5001', { topics: ['machine-learning', 'deep-learning'] })],
    ['IS4002', card('IS4002', { topics: ['security'] })],
    ['IT5003', card('IT5003', { topics: ['algorithms-theory'] })],
    ['CS4004', card('CS4004', { topics: ['security'] })],
  ]);
  const evening = {
    ...course('CS5001', [lesson('Lecture', '1', 'Monday', '1830', '2030')]),
    title: 'Neural Networks and Deep Learning',
  };
  const day = {
    ...course('IS4002', [lesson('Lecture', '1', 'Tuesday', '1000', '1200')], { examDate: '2027-04-27T09:00:00.000Z' }),
    title: 'Computer Vision Security',
    level: 4000 as const,
  };
  const essential = {
    ...course('IT5003', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')]),
    title: 'Data Structures and Algorithms',
    group: 'essential' as const,
  };
  const semesterOne = {
    ...course('CS4004', [lesson('Lecture', '1', 'Friday', '1830', '2030')], {}, 1),
    level: 4000 as const,
  };
  const rows = [evening, day, essential, semesterOne].map((c) => buildRow(c, 2, cards));
  const codes = (f: Partial<Filters>, fits?: Map<string, Fit>) =>
    rows.filter((r) => matches(r, { ...DEFAULT_FILTERS, ...f }, fits?.get(r.course.code))).map((r) => r.course.code);
  const fit = (kind: Fit['kind']): Fit => ({
    kind,
    text: '',
    conflicts: [],
    examClashes: [],
    approximate: false,
    complete: true,
    sameClass: [],
  });

  it('hides courses with no class this semester until asked', () => {
    expect(codes({})).toEqual(['CS5001', 'IS4002', 'IT5003']);
    expect(codes({ offered: false })).toEqual(['CS5001', 'IS4002', 'IT5003', 'CS4004']);
  });

  it('matches text against the code and the start of title words', () => {
    expect(codes({ text: 'neural' })).toEqual(['CS5001']);
    expect(codes({ text: '  DEEP   neur ' })).toEqual(['CS5001']);
    expect(codes({ text: 'it5003' })).toEqual(['IT5003']);
    expect(codes({ text: '500' })).toEqual(['CS5001', 'IT5003']);
    expect(codes({ text: 'zzz' })).toEqual([]);
    // "is" finds the IS code, not the "is" inside "Vision".
    expect(textMatches({ code: 'CS4243', title: 'Computer Vision' }, 'is')).toBe(false);
    expect(textMatches({ code: 'IS4002', title: 'Computer Vision Security' }, 'is')).toBe(true);
    expect(textMatches({ code: 'CS4243', title: 'Computer Vision' }, '')).toBe(true);
  });

  it('folds full-width letters, and matches nothing when the box holds no letter or digit', () => {
    const cv = { code: 'CS4243', title: 'Computer Vision' };
    const fullWidth = String.fromCharCode(0xff23, 0xff33, 0xff14, 0xff12); // "CS42" in full-width forms
    expect(searchWords(` ${fullWidth} Vis`)).toEqual(['cs42', 'vis']);
    expect(textMatches(cv, fullWidth)).toBe(true);
    expect(textMatches({ code: 'IS4002', title: 'Security' }, fullWidth)).toBe(false);
    // Blank means no search. Punctuation alone is a search that nothing can match.
    expect(textMatches(cv, '   ')).toBe(true);
    for (const junk of ['%', '(((', '.*', String.fromCharCode(0x673a, 0x5668)]) {
      expect(textMatches(cv, junk), junk).toBe(false);
      expect(filtersChanged({ ...DEFAULT_FILTERS, text: junk }), junk).toBe(1);
    }
    expect(codes({ text: '%' })).toEqual([]);
  });

  it('filters by group, level and topic', () => {
    expect(codes({ group: 'essential' })).toEqual(['IT5003']);
    expect(codes({ group: 'industry-readiness' })).toEqual([]);
    expect(codes({ level: 4000 })).toEqual(['IS4002']);
    expect(codes({ level: 5000 })).toEqual(['CS5001', 'IT5003']);
    expect(codes({ topics: ['security'] })).toEqual(['IS4002']);
    expect(codes({ topics: ['security', 'deep-learning'] })).toEqual(['CS5001', 'IS4002']);
    expect(codes({ topics: ['quantum'] })).toEqual([]);
  });

  it('filters by evening lectures and no listed exam', () => {
    expect(codes({ evening: true })).toEqual(['CS5001', 'IT5003']);
    expect(codes({ noExam: true })).toEqual(['CS5001', 'IT5003']);
  });

  it('offers no filter that rests on reviews', () => {
    expect(Object.keys(DEFAULT_FILTERS)).toEqual([
      'text',
      'group',
      'level',
      'topics',
      'offered',
      'evening',
      'noExam',
      'fits',
    ]);
  });

  it('does not count a course with no class this semester as evening or exam-free', () => {
    expect(codes({ offered: false, evening: true })).not.toContain('CS4004');
    expect(codes({ offered: false, noExam: true })).not.toContain('CS4004');
  });

  it('keeps only courses that fit, and ignores the fit filter when there is no plan', () => {
    const fits = new Map<string, Fit>([
      ['CS5001', fit('in-plan')],
      ['IS4002', fit('fits')],
      ['IT5003', fit('clash')],
    ]);
    expect(codes({ fits: true }, fits)).toEqual(['CS5001', 'IS4002']);
    expect(codes({ fits: true })).toEqual(['CS5001', 'IS4002', 'IT5003']);
    fits.set('IS4002', fit('exam-clash'));
    expect(codes({ fits: true }, fits)).toEqual(['CS5001']);
  });

  it('combines filters', () => {
    expect(codes({ text: 'data', group: 'essential', evening: true, noExam: true })).toEqual(['IT5003']);
    expect(codes({ text: 'data', level: 4000 })).toEqual([]);
  });

  it('counts the filters that differ from the defaults', () => {
    expect(filtersChanged(DEFAULT_FILTERS)).toBe(0);
    expect(filtersChanged({ ...DEFAULT_FILTERS, text: '   ' })).toBe(0);
    expect(filtersChanged({ ...DEFAULT_FILTERS, text: 'x', offered: false, topics: ['cloud', 'security'] })).toBe(3);
  });

  it('sorts by course code, without changing the rows it was given', () => {
    expect(sortRows(rows).map((r) => r.course.code)).toEqual(['CS4004', 'CS5001', 'IS4002', 'IT5003']);
    expect(rows.map((r) => r.course.code)).toEqual(['CS5001', 'IS4002', 'IT5003', 'CS4004']);
  });

  it('lists only topics that a listed course carries, in the order of the topic list', () => {
    expect(usedTopics(rows)).toEqual(['machine-learning', 'deep-learning', 'security', 'algorithms-theory']);
    expect(usedTopics([])).toEqual([]);
  });

  it('gives a course with no card no topics, and holds nothing about reviews in a row', () => {
    const row = buildRow(course('CS5999', []), 2, cards);
    expect(row.topics).toEqual([]);
    expect(row.evening).toBe(false);
    expect(row.noExam).toBe(true);
    expect(Object.keys(row)).toEqual(['course', 'offering', 'topics', 'evening', 'noExam']);
  });

  it('takes topics from the course own card, not from another code for the same class', () => {
    const twins = new Map([['AA4001', card('AA4001', { topics: ['security'] })]]);
    const graduate = { ...course('AA5001', []), aliases: ['AA4001'] };
    expect(buildRow(graduate, 2, twins).topics).toEqual([]);
  });

  it('drops a topic the topic list does not define, even one named like a built-in property', () => {
    const odd = new Map([
      ['CS5001', card('CS5001', { topics: ['constructor', 'security', 'toString', 'nonsense'] as unknown as Topic[] })],
    ]);
    expect(buildRow(course('CS5001', []), 2, odd).topics).toEqual(['security']);
  });
});

describe('clashes inside the plan', () => {
  const tue = (code: string) => course(code, [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]);
  const a = course('AA5001', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')], {
    examDate: '2027-04-27T09:00:00.000Z',
    examDuration: 120,
  });
  const b = tue('AA5002');
  const c = course('AA5003', [lesson('Lecture', '1', 'Friday', '0900', '1100')], {
    examDate: '2027-04-27T10:00:00.000Z',
    examDuration: null,
  });
  const block = {
    id: 'block-1',
    label: 'Job',
    day: 'Tuesday' as const,
    startTime: '1900',
    endTime: '2000',
    weeks: [1, 2],
  };
  const base: Selection = { semester: 2, courses: [a, b, c], blocks: [block] };
  const result = check(base);

  it('names each overlapping pair once', () => {
    expect(result.fits).toBe(false);
    expect(clashPairs(result.conflicts).sort()).toEqual([
      'AA5001 and AA5002',
      'AA5001 and your block "Job"',
      'AA5002 and your block "Job"',
    ]);
    expect(clashPairs([...result.conflicts, ...result.conflicts])).toHaveLength(3);
    expect(clashPairs([])).toEqual([]);
  });

  it('gives a course in the plan the overlaps that involve it, and leaves other fits alone', () => {
    const plain = fitOf(base, result, a);
    expect(plain).toMatchObject({ kind: 'in-plan', text: 'In your plan', conflicts: [], examClashes: [] });

    const mine = withPlanClashes(plain, 'AA5001', result);
    expect(mine.kind).toBe('in-plan');
    expect(mine.text).toBe('In your plan');
    expect(mine.conflicts).toHaveLength(2);
    expect(mine.examClashes).toEqual([expect.objectContaining({ a: 'AA5001', b: 'AA5003', assumedDuration: true })]);
    expect(ownClashNote(mine, 'AA5001')).toBe(
      'Clashes there with AA5002 and your block "Job". Its exam overlaps the AA5003 exam.',
    );

    // AA5003 overlaps no lesson, only an exam.
    const third = withPlanClashes(fitOf(base, result, c), 'AA5003', result);
    expect(third.conflicts).toEqual([]);
    expect(ownClashNote(third, 'AA5003')).toBe('Its exam overlaps the AA5001 exam.');

    // A candidate keeps the fit that fitOf gave it, untouched.
    const candidate = fitOf(base, result, tue('AA5004'));
    expect(withPlanClashes(candidate, 'AA5004', result)).toBe(candidate);
    expect(ownClashNote(candidate, 'AA5004')).toBe('');
  });

  it('adds nothing to a course in a plan that fits', () => {
    const calm: Selection = {
      semester: 2,
      courses: [a, course('AA5005', [lesson('Lecture', '1', 'Monday', '0900', '1100')])],
    };
    const fit = fitOf(calm, check(calm), a);
    expect(withPlanClashes(fit, 'AA5001', check(calm))).toBe(fit);
    expect(ownClashNote(fit, 'AA5001')).toBe('');
  });

  it('says another code for the same class in the plan is that, not an ordinary clash', () => {
    const under = { ...course('AA4010', [lesson('Lecture', '1', 'Friday', '1000', '1200')]), aliases: ['AA5010'] };
    const grad = course('AA5010', [lesson('Lecture', '1', 'Friday', '1000', '1200')]);
    const other = course('AA5011', [lesson('Lecture', '1', 'Friday', '1100', '1300')]);
    const twins: Selection = { semester: 2, courses: [under, grad, other] };
    const twinsResult = check(twins);
    const mine = withPlanClashes(fitOf(twins, twinsResult, grad), 'AA5010', twinsResult);
    expect(mine.sameClass).toEqual(['AA4010']);
    expect(ownClashNote(mine, 'AA5010')).toBe(
      'NUSMods lists it as another code for AA4010. Clashes there with AA5011.',
    );
  });

  it('names two codes for one class as that in the list of overlapping pairs, whichever side lists the alias', () => {
    const under = { ...course('AA4010', [lesson('Lecture', '1', 'Friday', '1000', '1200')]), aliases: ['AA5010'] };
    const grad = course('AA5010', [lesson('Lecture', '1', 'Friday', '1000', '1200')]);
    const other = course('AA5011', [lesson('Lecture', '1', 'Friday', '1100', '1300')]);
    const all = [under, grad, other];
    const twinsResult = check({ semester: 2, courses: all });
    const aliasesOf = (code: string) => all.find((c) => c.code === code)?.aliases ?? [];
    expect(clashPairs(twinsResult.conflicts, aliasesOf).sort()).toEqual([
      'AA4010 and AA5010 (NUSMods lists AA5010 as another code for AA4010)',
      'AA4010 and AA5011',
      'AA5010 and AA5011',
    ]);
    // Without the aliases the pair reads as any other.
    expect(clashPairs(twinsResult.conflicts)).toContain('AA4010 and AA5010');
    // Listed on the other side only.
    const otherSide = (code: string) => (code === 'AA5010' ? ['AA4010'] : []);
    expect(clashPairs(twinsResult.conflicts, otherSide)).toContain(
      'AA4010 and AA5010 (NUSMods lists AA5010 as another code for AA4010)',
    );
  });

  it('joins a list in words', () => {
    expect(joinList([])).toBe('');
    expect(joinList(['A'])).toBe('A');
    expect(joinList(['A', 'B'])).toBe('A and B');
    expect(joinList(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

describe('wantedCode', () => {
  it('reads the course code a link asks for', () => {
    expect(wantedCode(null)).toBeNull();
    expect(wantedCode(' cs5242 ')).toEqual({ code: 'CS5242', shown: 'CS5242' });
    expect(wantedCode('NOPE1234')).toEqual({ code: 'NOPE1234', shown: 'NOPE1234' });
  });

  it('treats a blank segment as no code, and never echoes odd characters', () => {
    expect(wantedCode('')).toBeNull();
    expect(wantedCode('   ')).toBeNull();
    const override = String.fromCharCode(0x202e);
    expect(wantedCode(`${override}EVIL`)).toEqual({ code: `${override}EVIL`, shown: '' });
    expect(wantedCode('<script>')?.shown).toBe('');
    expect(wantedCode('A'.repeat(5000))?.shown).toBe('');
  });
});

describe('the page sources', () => {
  // Built from code points so that this file passes its own check.
  const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

  it('hold no em dash and no en dash', () => {
    const root = join(__dirname, '..');
    const files = [
      join(root, 'views', 'Courses.tsx'),
      join(root, 'styles', 'courses.css'),
      ...readdirSync(join(root, 'views', 'courses')).map((f) => join(root, 'views', 'courses', f)),
      ...readdirSync(__dirname)
        .filter((f) => f.startsWith('courses'))
        .map((f) => join(__dirname, f)),
    ];
    expect(files.length).toBeGreaterThan(6);
    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(DASHES);
    }
  });
});
