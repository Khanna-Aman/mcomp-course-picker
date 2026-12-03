import { check, checkWith, examClashes, lessonGroups, maskToWeeks, toMinutes, weeksToMask } from '../lib/clash';
import type { BusyBlock } from '../lib/types';
import { ALL_WEEKS, course, lesson } from './fixtures';

describe('time helpers', () => {
  it('converts HHMM to minutes', () => {
    expect(toMinutes('0000')).toBe(0);
    expect(toMinutes('1830')).toBe(18 * 60 + 30);
  });

  it('round-trips week lists through a bitmask and drops weeks outside 1 to 13', () => {
    expect(maskToWeeks(weeksToMask([1, 7, 13]))).toEqual([1, 7, 13]);
    expect(maskToWeeks(weeksToMask([0, 3, 14]))).toEqual([3]);
  });

  it('drops week numbers that would wrap around a 32-bit shift, and fractions', () => {
    // 1 << 33 equals 1 << 1 in JavaScript, so 33 would otherwise read as week 1.
    expect(maskToWeeks(weeksToMask([33, 45, -31, 1.5, Number.NaN, 5]))).toEqual([5]);
    expect(weeksToMask([33])).toBe(0);
  });
});

describe('check: week-by-week overlap', () => {
  const firstHalf = course('AA5001', [lesson('Lecture', '1', 'Friday', '1830', '2030', [1, 2, 3, 4, 5, 6])]);
  const secondHalf = course('AA5002', [lesson('Lecture', '1', 'Friday', '1830', '2030', [8, 9, 10, 11, 12, 13])]);
  const throughWeek7 = course('AA5003', [lesson('Lecture', '1', 'Friday', '1830', '2030', [1, 2, 3, 4, 5, 6, 7])]);
  const fromWeek7 = course('AA5004', [lesson('Lecture', '1', 'Friday', '1830', '2030', [7, 8, 9, 10, 11, 12, 13])]);

  it('lets two half-semester courses share an evening when their weeks do not meet', () => {
    const res = check({ semester: 2, courses: [firstHalf, secondHalf] });
    expect(res.fits).toBe(true);
    expect(res.conflicts).toEqual([]);
  });

  it('reports the single shared week when two half-semester courses both meet in week 7', () => {
    const res = check({ semester: 2, courses: [throughWeek7, fromWeek7] });
    expect(res.fits).toBe(false);
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0].weeks).toEqual([7]);
    expect([res.conflicts[0].a.owner, res.conflicts[0].b.owner].sort()).toEqual(['AA5003', 'AA5004']);
  });

  it('treats back-to-back lessons as no overlap', () => {
    const a = course('AA5005', [lesson('Lecture', '1', 'Monday', '1600', '1800')]);
    const b = course('AA5006', [lesson('Lecture', '1', 'Monday', '1800', '2000')]);
    expect(check({ semester: 2, courses: [a, b] }).fits).toBe(true);
  });

  it('treats the same time on different days as no overlap', () => {
    const a = course('AA5007', [lesson('Lecture', '1', 'Monday', '1830', '2030')]);
    const b = course('AA5008', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]);
    expect(check({ semester: 2, courses: [a, b] }).fits).toBe(true);
  });
});

describe('check: choosing classes', () => {
  const lecture = course('BB5001', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')]);
  const withTutorials = course('BB5002', [
    lesson('Lecture', '1', 'Thursday', '1830', '2030'),
    lesson('Tutorial', '1', 'Wednesday', '1900', '2000'),
    lesson('Tutorial', '2', 'Tuesday', '1000', '1100'),
  ]);

  it('picks the tutorial class that avoids the clash', () => {
    const res = check({ semester: 2, courses: [lecture, withTutorials] });
    expect(res.fits).toBe(true);
    expect(res.assignment['BB5002|Tutorial'].classNos).toEqual(['2']);
  });

  it('honours a pinned class even when it clashes', () => {
    const res = check({ semester: 2, courses: [lecture, withTutorials], pinned: { 'BB5002|Tutorial': '1' } });
    expect(res.fits).toBe(false);
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0].weeks).toEqual(ALL_WEEKS);
  });

  it('leaves a skipped lesson type out of the check', () => {
    const onlyBadTutorial = course('BB5003', [
      lesson('Lecture', '1', 'Thursday', '1400', '1600'),
      lesson('Tutorial', '1', 'Wednesday', '1900', '2000'),
    ]);
    expect(check({ semester: 2, courses: [lecture, onlyBadTutorial] }).fits).toBe(false);
    expect(check({ semester: 2, courses: [lecture, onlyBadTutorial], skip: ['BB5003|Tutorial'] }).fits).toBe(true);
  });

  it('merges classes that meet at identical times into one option', () => {
    const labs = course('BB5004', [
      lesson('Laboratory', '2A', 'Monday', '1400', '1600'),
      lesson('Laboratory', '2B', 'Monday', '1400', '1600'),
      lesson('Laboratory', '3A', 'Monday', '1600', '1800'),
    ]);
    const groups = lessonGroups(labs, 2);
    expect(groups).toHaveLength(1);
    expect(groups[0].options.map((o) => o.classNos)).toEqual([['2A', '2B'], ['3A']]);
  });

  it('does not count two lessons of the same class as a clash with each other', () => {
    const twiceAWeek = course('BB5005', [
      lesson('Lecture', '1', 'Monday', '1000', '1200'),
      lesson('Lecture', '1', 'Wednesday', '1000', '1200'),
    ]);
    expect(check({ semester: 2, courses: [twiceAWeek] }).fits).toBe(true);
  });

  it('needs every lesson of a class to be free, not just one of them', () => {
    const twiceAWeek = course('BB5006', [
      lesson('Lecture', '1', 'Monday', '1000', '1200'),
      lesson('Lecture', '1', 'Wednesday', '1830', '2030'),
    ]);
    expect(check({ semester: 2, courses: [lecture, twiceAWeek] }).fits).toBe(false);
  });

  it('returns the least-bad choice when nothing fits', () => {
    const blocker = course('BB5007', [lesson('Lecture', '1', 'Friday', '0900', '1200')]);
    const options = course('BB5008', [
      lesson('Tutorial', '1', 'Friday', '0900', '1000', [1, 2, 3, 4, 5, 6]),
      lesson('Tutorial', '2', 'Friday', '1000', '1100', [3]),
    ]);
    const res = check({ semester: 2, courses: [blocker, options] });
    expect(res.fits).toBe(false);
    expect(res.conflicts).toHaveLength(1);
    // Both tutorials overlap the lecture once. Class 2 does so in one week, class 1 in six.
    expect(res.assignment['BB5008|Tutorial'].classNos).toEqual(['2']);
    expect(res.conflicts[0].weeks).toEqual([3]);
    expect(res.searchComplete).toBe(true);
  });

  it('breaks a tie on overlap count by the fewest clashing weeks, whatever the class order', () => {
    const blocker = course('BB5020', [lesson('Lecture', '1', 'Friday', '0900', '1200')]);
    const options = course('BB5021', [
      lesson('Tutorial', '1', 'Friday', '0900', '1000', [3]),
      lesson('Tutorial', '2', 'Friday', '1000', '1100', [1, 2, 3, 4, 5, 6]),
    ]);
    const res = check({ semester: 2, courses: [options, blocker] });
    expect(res.assignment['BB5021|Tutorial'].classNos).toEqual(['1']);
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0].weeks).toEqual([3]);
  });

  it('names the pinned class, not a twin that meets at the same time', () => {
    const labs = course('BB5030', [
      lesson('Laboratory', '2A', 'Wednesday', '1900', '2000'),
      lesson('Laboratory', '2B', 'Wednesday', '1900', '2000'),
    ]);
    const res = check({ semester: 2, courses: [lecture, labs], pinned: { 'BB5030|Laboratory': '2B' } });
    expect(res.fits).toBe(false);
    expect(res.assignment['BB5030|Laboratory'].classNos).toEqual(['2B']);
    const lab = [res.conflicts[0].a, res.conflicts[0].b].find((s) => s.owner === 'BB5030');
    expect(lab?.classNo).toBe('2B');
    expect(res.unknownPins).toEqual([]);
  });

  it('reports a pin on a class that does not exist and checks with every class open', () => {
    const res = check({ semester: 2, courses: [lecture, withTutorials], pinned: { 'BB5002|Tutorial': '9' } });
    expect(res.unknownPins).toEqual(['BB5002|Tutorial']);
    expect(res.fits).toBe(true);
    expect(res.assignment['BB5002|Tutorial'].classNos).toEqual(['2']);
  });

  it('reports a pin on a lesson type the course does not have', () => {
    const res = check({ semester: 2, courses: [withTutorials], pinned: { 'BB5002|Laboratory': '1' } });
    expect(res.unknownPins).toEqual(['BB5002|Laboratory']);
    expect(res.fits).toBe(true);
  });

  it('does not report a pin on a lesson type that is skipped, or one named like an object method', () => {
    const res = check({
      semester: 2,
      courses: [withTutorials],
      skip: ['BB5002|Laboratory', 'BB5002|Tutorial'],
      pinned: { 'BB5002|Laboratory': '1', 'BB5002|Tutorial': '9' },
    });
    expect(res.unknownPins).toEqual([]);
    const proto = course('BB5040', [lesson('toString', '1', 'Monday', '0900', '1000')]);
    expect(check({ semester: 2, courses: [proto] }).unknownPins).toEqual([]);
  });

  it('counts a course listed twice only once', () => {
    const withExam = course('BB5050', [lesson('Lecture', '1', 'Monday', '0900', '1000')], {
      examDate: '2027-04-27T09:00:00.000Z',
      examDuration: 120,
    });
    const res = check({ semester: 2, courses: [withExam, withExam] });
    expect(res.fits).toBe(true);
    expect(res.examClashes).toEqual([]);
    expect(Object.keys(res.assignment)).toEqual(['BB5050|Lecture']);
  });

  it('solves a chain where the first free option of one course blocks another', () => {
    const a = course('BB5010', [
      lesson('Tutorial', '1', 'Monday', '0900', '1000'),
      lesson('Tutorial', '2', 'Monday', '1000', '1100'),
    ]);
    const b = course('BB5011', [lesson('Tutorial', '1', 'Monday', '0900', '1000')]);
    const res = check({ semester: 2, courses: [a, b] });
    expect(res.fits).toBe(true);
    expect(res.assignment['BB5010|Tutorial'].classNos).toEqual(['2']);
  });
});

describe('check: busy blocks', () => {
  const tuesday: BusyBlock = {
    id: 'job',
    label: 'Part-time job',
    day: 'Tuesday',
    startTime: '1800',
    endTime: '2000',
    weeks: ALL_WEEKS,
  };
  const evening = course('CC5001', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]);

  it('reports a clash with a commitment the student added', () => {
    const res = check({ semester: 2, courses: [evening], blocks: [tuesday] });
    expect(res.fits).toBe(false);
    expect(res.conflicts[0].a.kind).toBe('block');
    expect(res.conflicts[0].b.owner).toBe('CC5001');
  });

  it('ignores a block that only covers other weeks', () => {
    const lateStart = course('CC5002', [lesson('Lecture', '1', 'Tuesday', '1830', '2030', [7, 8, 9, 10, 11, 12, 13])]);
    const res = check({ semester: 2, courses: [lateStart], blocks: [{ ...tuesday, weeks: [1, 2, 3, 4, 5, 6] }] });
    expect(res.fits).toBe(true);
  });

  it('never reports two busy blocks against each other', () => {
    const res = check({ semester: 2, courses: [], blocks: [tuesday, { ...tuesday, id: 'club' }] });
    expect(res.fits).toBe(true);
  });
});

describe('check: semesters and missing data', () => {
  it('lists a course that is not offered in the chosen semester', () => {
    const sem1Only = course('DD5001', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1);
    const res = check({ semester: 2, courses: [sem1Only] });
    expect(res.notOffered).toEqual(['DD5001']);
    expect(res.fits).toBe(true);
  });

  it('lists a course that is offered but has no lessons published', () => {
    const res = check({ semester: 2, courses: [course('DD5002', [])] });
    expect(res.noTimetable).toEqual(['DD5002']);
  });

  it('assumes every week for a date-range lesson and marks the result approximate', () => {
    const ranged = course('DD5003', [
      lesson('Lecture', '1', 'Monday', '1000', '1200', { start: '2027-01-11', end: '2027-02-15' }),
    ]);
    const other = course('DD5004', [lesson('Lecture', '1', 'Monday', '1100', '1300', [13])]);
    const res = check({ semester: 2, courses: [ranged, other] });
    expect(res.fits).toBe(false);
    expect(res.approximate).toBe(true);
  });

  it('assumes every week for a lesson with an empty or unusable week list, and never hides the clash', () => {
    const other = course('DD5010', [lesson('Lecture', '1', 'Monday', '1100', '1300', [13])]);
    for (const weeks of [[], [0], [14, 33]]) {
      const unknown = course('DD5011', [lesson('Lecture', '1', 'Monday', '1000', '1200', weeks)]);
      const res = check({ semester: 2, courses: [unknown, other] });
      expect(res.fits).toBe(false);
      expect(res.conflicts[0].weeks).toEqual([13]);
      expect(res.approximate).toBe(true);
    }
  });

  it('is not approximate when every lesson has a week list', () => {
    const a = course('DD5020', [lesson('Lecture', '1', 'Monday', '1000', '1200')]);
    expect(check({ semester: 2, courses: [a] }).approximate).toBe(false);
  });
});

describe('exam clashes', () => {
  const exam = (code: string, examDate: string | null, examDuration: number | null = 120) =>
    course(code, [], { examDate, examDuration });

  it('flags two exams whose times overlap', () => {
    const clashes = examClashes(
      [exam('EE5001', '2027-04-27T09:00:00.000Z'), exam('EE5002', '2027-04-27T10:00:00.000Z')],
      2,
    );
    expect(clashes).toEqual([
      {
        a: 'EE5001',
        b: 'EE5002',
        aStart: '2027-04-27T09:00:00.000Z',
        bStart: '2027-04-27T10:00:00.000Z',
        assumedDuration: false,
      },
    ]);
  });

  it('assumes two hours, and says so, when a duration is zero, negative or not a number', () => {
    for (const bad of [0, -60, Number.NaN, null]) {
      const clashes = examClashes(
        [exam('EE5010', '2027-04-27T09:00:00.000Z', bad), exam('EE5011', '2027-04-27T10:30:00.000Z')],
        2,
      );
      expect(clashes).toHaveLength(1);
      expect(clashes[0].assumedDuration).toBe(true);
    }
  });

  it('does not flag the same course against itself', () => {
    const one = exam('EE5012', '2027-04-27T09:00:00.000Z');
    expect(examClashes([one, one], 2)).toEqual([]);
  });

  it('does not flag exams that only touch', () => {
    expect(
      examClashes([exam('EE5003', '2027-04-27T09:00:00.000Z'), exam('EE5004', '2027-04-27T11:00:00.000Z')], 2),
    ).toEqual([]);
  });

  it('assumes two hours when the duration is missing', () => {
    expect(
      examClashes([exam('EE5005', '2027-04-27T09:00:00.000Z', null), exam('EE5006', '2027-04-27T10:59:00.000Z')], 2),
    ).toHaveLength(1);
  });

  it('ignores courses with no exam listed', () => {
    expect(examClashes([exam('EE5007', null), exam('EE5008', '2027-04-27T09:00:00.000Z')], 2)).toEqual([]);
  });
});

describe('checkWith', () => {
  it('answers whether one more course fits beside a selection', () => {
    const base = course('FF5001', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
    const clashing = course('FF5002', [lesson('Lecture', '1', 'Thursday', '1900', '2100')]);
    const free = course('FF5003', [lesson('Lecture', '1', 'Friday', '1900', '2100')]);
    expect(checkWith({ semester: 2, courses: [base] }, clashing).fits).toBe(false);
    expect(checkWith({ semester: 2, courses: [base] }, free).fits).toBe(true);
    expect(checkWith({ semester: 2, courses: [base] }, base).fits).toBe(true);
  });
});
