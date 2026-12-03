import { groupOf, levelOf, normalizeModule, NormalizeError } from '../lib/normalize';

const raw = (over: Record<string, unknown> = {}) => ({
  moduleCode: 'CS5999',
  title: 'Example Course',
  moduleCredit: '4',
  department: 'Computer Science',
  description: '  An example description.  ',
  workload: [2, 1, 0, 3, 4],
  preclusion: 'CS4999',
  aliases: ['CS4999'],
  gradingBasisDescription: 'Graded',
  semesterData: [
    {
      semester: 2,
      timetable: [
        {
          classNo: 'G1',
          lessonType: 'Lecture',
          day: 'Thursday',
          startTime: '1830',
          endTime: '2030',
          weeks: [3, 1, 2],
          venue: 'COM3-MPH',
          size: 120,
        },
      ],
    },
  ],
  ...over,
});

const withLesson = (lesson: Record<string, unknown>) =>
  raw({ semesterData: [{ semester: 2, timetable: [{ ...raw().semesterData[0].timetable[0], ...lesson }] }] });

describe('course code helpers', () => {
  it('reads the level from the first digit', () => {
    expect(levelOf('CS4248')).toBe(4000);
    expect(levelOf('IT5100D')).toBe(5000);
    expect(levelOf('CS6208')).toBeNull();
  });

  it('sorts codes into the three groups the degree uses', () => {
    expect(groupOf('IT5003')).toBe('essential');
    expect(groupOf('IT5100F')).toBe('industry-readiness');
    expect(groupOf('CS5999')).toBe('elective');
    expect(groupOf('IS4010')).toBe('elective');
  });

  it('leaves out courses the site does not cover', () => {
    expect(groupOf('IT5001X')).toBeNull();
    expect(groupOf('CS3243')).toBeNull();
    expect(groupOf('CS6208')).toBeNull();
    expect(groupOf('CP5106')).toBeNull();
    expect(groupOf('DSA4213')).toBeNull();
  });
});

describe('normalizeModule', () => {
  it('keeps the fields the site shows and sorts the weeks', () => {
    const c = normalizeModule(raw());
    expect(c).toMatchObject({
      code: 'CS5999',
      units: 4,
      level: 5000,
      group: 'elective',
      description: 'An example description.',
      preclusion: 'CS4999',
      aliases: ['CS4999'],
    });
    expect(c.offerings).toHaveLength(1);
    expect(c.offerings[0].examDate).toBeNull();
    expect(c.offerings[0].lessons[0].weeks).toEqual([1, 2, 3]);
  });

  it('drops special-term offerings and keeps regular semesters in order', () => {
    const c = normalizeModule(
      raw({
        semesterData: [
          { semester: 3, timetable: [] },
          { semester: 2, timetable: [] },
          { semester: 1, timetable: [], examDate: '2026-11-21T01:00:00.000Z', examDuration: 120 },
        ],
      }),
    );
    expect(c.offerings.map((o) => o.semester)).toEqual([1, 2]);
    expect(c.offerings[0].examDuration).toBe(120);
  });

  it('accepts a course with no offering this year', () => {
    expect(normalizeModule(raw({ moduleCode: 'IT5010', semesterData: [] })).offerings).toEqual([]);
  });

  it('keeps a date-range week description as it is', () => {
    const c = normalizeModule(withLesson({ weeks: { start: '2027-01-11', end: '2027-02-15', weekInterval: 2 } }));
    expect(c.offerings[0].lessons[0].weeks).toEqual({ start: '2027-01-11', end: '2027-02-15', weekInterval: 2 });
  });

  it.each([
    ['a time that is not HHMM', { startTime: '6pm' }],
    ['a lesson that ends before it starts', { startTime: '2030', endTime: '1830' }],
    ['a week number above 13', { weeks: [1, 14] }],
    ['an unknown day', { day: 'Funday' }],
    ['weeks in an unknown shape', { weeks: 'all' }],
  ])('refuses %s', (_name, lesson) => {
    expect(() => normalizeModule(withLesson(lesson))).toThrow(NormalizeError);
  });

  it('refuses a record without semesterData', () => {
    expect(() => normalizeModule(raw({ semesterData: undefined }))).toThrow(NormalizeError);
  });

  it('refuses an exam date that does not parse', () => {
    expect(() => normalizeModule(raw({ semesterData: [{ semester: 2, timetable: [], examDate: 'soon' }] }))).toThrow(
      NormalizeError,
    );
  });

  it('refuses an exam date with no time zone, and stores the rest as one UTC instant', () => {
    const withExam = (examDate: string) => raw({ semesterData: [{ semester: 2, timetable: [], examDate }] });
    expect(() => normalizeModule(withExam('2027-04-27T09:00:00'))).toThrow(NormalizeError);
    expect(() => normalizeModule(withExam('2027-04-27'))).toThrow(NormalizeError);
    expect(normalizeModule(withExam('2027-04-27T17:00:00+08:00')).offerings[0].examDate).toBe(
      '2027-04-27T09:00:00.000Z',
    );
    expect(normalizeModule(withExam('2027-04-27T09:00:00Z')).offerings[0].examDate).toBe('2027-04-27T09:00:00.000Z');
  });

  it.each([
    ['a semester given as text', { semester: '2', timetable: [] }],
    ['a semester number that does not exist', { semester: 5, timetable: [] }],
    ['a missing semester', { timetable: [] }],
    ['a timetable that is not a list', { semester: 2, timetable: { 0: {} } }],
    ['a missing timetable', { semester: 2 }],
    ['a special term whose timetable is not a list', { semester: 3, timetable: null }],
  ])('refuses %s', (_name, entry) => {
    expect(() => normalizeModule(raw({ semesterData: [entry] }))).toThrow(NormalizeError);
  });

  it('refuses a semester that is listed twice', () => {
    expect(() =>
      normalizeModule(
        raw({
          semesterData: [
            { semester: 2, timetable: [] },
            { semester: 2, timetable: [] },
          ],
        }),
      ),
    ).toThrow(NormalizeError);
  });

  it.each([0, -120, Number.NaN, Number.POSITIVE_INFINITY, '120', null])(
    'keeps no exam duration when NUSMods gives %s',
    (examDuration) => {
      const c = normalizeModule(
        raw({ semesterData: [{ semester: 2, timetable: [], examDate: '2027-04-27T09:00:00.000Z', examDuration }] }),
      );
      expect(c.offerings[0].examDuration).toBeNull();
    },
  );

  it('refuses a course outside the scope of the site', () => {
    expect(() => normalizeModule(raw({ moduleCode: 'CS6208' }))).toThrow(NormalizeError);
  });
});
