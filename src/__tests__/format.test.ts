import {
  compressWeeks,
  dateStamp,
  describeLesson,
  describeWeeks,
  examStart,
  examWindow,
  isEvening,
  lessonSummary,
} from '../lib/format';
import { ALL_WEEKS, lesson } from './fixtures';

describe('weeks in words', () => {
  it('compresses runs and keeps singles', () => {
    expect(compressWeeks([1, 2, 3, 7, 9, 10])).toBe('1 to 3, 7, 9, 10');
    expect(compressWeeks([5])).toBe('5');
    expect(compressWeeks([3, 1, 2, 2])).toBe('1 to 3');
  });

  it('names the common patterns', () => {
    expect(describeWeeks(ALL_WEEKS)).toBe('every week');
    expect(describeWeeks([1, 2, 3, 4, 5, 6, 7])).toBe('weeks 1 to 7');
    expect(describeWeeks([3, 5, 7, 9, 11, 13])).toBe('odd weeks 3 to 13');
    expect(describeWeeks([2, 4, 6, 8])).toBe('even weeks 2 to 8');
    expect(describeWeeks([4])).toBe('week 4');
    expect(describeWeeks([])).toBe('no weeks listed');
  });

  it('shows a date range as NUSMods gives it', () => {
    expect(describeWeeks({ start: '2027-01-11', end: '2027-02-15' })).toBe(
      '2027-01-11 to 2027-02-15 (dates from NUSMods)',
    );
  });
});

describe('lessons in words', () => {
  it('describes one lesson', () => {
    expect(describeLesson(lesson('Lecture', '1', 'Friday', '1830', '2030', [7, 8, 9, 10, 11, 12, 13]))).toBe(
      'Fri 1830 to 2030, weeks 7 to 13',
    );
  });

  it('lists each distinct time once per lesson type, in day order', () => {
    const summary = lessonSummary({
      semester: 2,
      examDate: null,
      examDuration: null,
      lessons: [
        lesson('Laboratory', '2B', 'Monday', '1400', '1600'),
        lesson('Lecture', '1', 'Wednesday', '1830', '2030'),
        lesson('Laboratory', '1A', 'Saturday', '1000', '1200'),
        lesson('Laboratory', '2A', 'Monday', '1400', '1600'),
      ],
    });
    expect(summary).toEqual([
      { lessonType: 'Laboratory', times: ['Mon 1400 to 1600, every week', 'Sat 1000 to 1200, every week'] },
      { lessonType: 'Lecture', times: ['Wed 1830 to 2030, every week'] },
    ]);
  });

  it('calls a lesson that starts at 1800 or later an evening lesson', () => {
    expect(isEvening(lesson('Lecture', '1', 'Monday', '1800', '2000'))).toBe(true);
    expect(isEvening(lesson('Lecture', '1', 'Monday', '1600', '1900'))).toBe(false);
  });
});

describe('Singapore time', () => {
  it('shows a UTC exam instant as Singapore wall-clock time', () => {
    expect(examStart('2027-04-27T09:00:00.000Z')).toBe('Tue 27 Apr 2027, 1700');
    expect(examWindow('2027-04-27T09:00:00.000Z', 120)).toBe('Tue 27 Apr 2027, 1700 to 1900');
  });

  it('rolls over to the next Singapore day when the UTC time is late', () => {
    expect(examStart('2027-04-27T17:30:00.000Z')).toBe('Wed 28 Apr 2027, 0130');
  });

  it('leaves out the end time when the duration is unknown', () => {
    expect(examWindow('2027-04-28T01:00:00.000Z', null)).toBe('Wed 28 Apr 2027, 0900');
  });

  it('stamps a date in Singapore time', () => {
    expect(dateStamp('2026-12-03T06:18:00.000Z')).toBe('3 Dec 2026');
    expect(dateStamp('2026-12-03T17:00:00.000Z')).toBe('4 Dec 2026');
  });
});
