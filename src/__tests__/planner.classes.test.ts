import { check } from '../lib/clash';
import {
  chosenClasses,
  classWord,
  groupViews,
  lessonsOfClass,
  meetingText,
  optionLabel,
  pinnedOption,
  splitKey,
} from '../views/planner/classes';
import { course, lesson } from './fixtures';

const WEEKS_3_TO_13 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

const deep = course('FT5242', [
  lesson('Tutorial', '2', 'Monday', '2030', '2130', WEEKS_3_TO_13),
  lesson('Lecture', '1', 'Monday', '1830', '2030'),
  lesson('Tutorial', '1', 'Monday', '2030', '2130', WEEKS_3_TO_13),
  lesson('Tutorial', '3', 'Friday', '1400', '1500', WEEKS_3_TO_13),
]);

const twice = course('FT4247', [
  lesson('Lecture', '1', 'Thursday', '1000', '1100'),
  lesson('Lecture', '1', 'Tuesday', '1000', '1200'),
]);

describe('class option labels', () => {
  it('labels one class with its time and weeks', () => {
    expect(optionLabel(['1'], [lesson('Tutorial', '1', 'Monday', '2030', '2130')])).toBe(
      'Class 1: Mon 2030 to 2130, every week',
    );
  });

  it('shows merged classes together', () => {
    expect(optionLabel(['2A', '2B'], [lesson('Laboratory', '2A', 'Monday', '1400', '1600', [3, 4, 5])])).toBe(
      'Classes 2A, 2B: Mon 1400 to 1600, weeks 3 to 5',
    );
  });

  it('joins both meetings of a class that meets twice a week, in day order', () => {
    const lessons = lessonsOfClass(twice, 2, 'Lecture', '1');
    expect(lessons.map((l) => l.day)).toEqual(['Tuesday', 'Thursday']);
    expect(meetingText(lessons)).toBe('Tue 1000 to 1200, every week and Thu 1000 to 1100, every week');
  });

  it('says so when a class has no time', () => {
    expect(meetingText([])).toBe('no time listed');
  });

  it('writes alternatives that meet at the same time as a choice', () => {
    expect(classWord(['1'])).toBe('class 1');
    expect(classWord(['2A', '2B'])).toBe('class 2A or 2B');
    expect(classWord(['1', '2', '3'])).toBe('class 1, 2 or 3');
  });
});

describe('groupViews', () => {
  it('gives one entry per lesson type and one option per distinct time', () => {
    const groups = groupViews(deep, 2);
    expect(groups.map((g) => g.key)).toEqual(['FT5242|Lecture', 'FT5242|Tutorial']);
    const tutorial = groups[1];
    expect(tutorial.options.map((o) => o.label)).toEqual([
      'Classes 1, 2: Mon 2030 to 2130, weeks 3 to 13',
      'Class 3: Fri 1400 to 1500, weeks 3 to 13',
    ]);
    expect(tutorial.options.map((o) => o.value)).toEqual(['1', '3']);
  });

  it('is empty for a course with no class this semester or no lessons', () => {
    expect(groupViews(course('FT5001', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1), 2)).toEqual([]);
    expect(groupViews(course('FT5002', []), 2)).toEqual([]);
  });

  it('finds the option a pin points at, also inside a merged option', () => {
    const tutorial = groupViews(deep, 2)[1];
    expect(pinnedOption(tutorial, '2')?.value).toBe('1');
    expect(pinnedOption(tutorial, '3')?.value).toBe('3');
    expect(pinnedOption(tutorial, '9')).toBeNull();
    expect(pinnedOption(tutorial, undefined)).toBeNull();
  });
});

describe('chosenClasses', () => {
  it('names the class the checker used for every lesson type, in plan order', () => {
    const other = course('FT5001', [lesson('Lecture', '1', 'Monday', '2030', '2130')]);
    const result = check({ semester: 2, courses: [other, deep] });
    const chosen = chosenClasses([other, deep], 2, result.assignment);
    expect(chosen.map((c) => `${c.key} ${c.classNos.join('/')}`)).toEqual([
      'FT5001|Lecture 1',
      'FT5242|Lecture 1',
      'FT5242|Tutorial 3',
    ]);
    expect(chosen[2].lessons).toHaveLength(1);
    expect(chosen[2].lessons[0].day).toBe('Friday');
  });

  it('uses the pinned class number, not the whole merged option', () => {
    const result = check({ semester: 2, courses: [deep], pinned: { 'FT5242|Tutorial': '2' } });
    const tutorial = chosenClasses([deep], 2, result.assignment).find((c) => c.lessonType === 'Tutorial');
    expect(tutorial?.classNos).toEqual(['2']);
  });

  it('leaves out skipped lesson types and courses without lessons', () => {
    const none = course('FT5002', []);
    const result = check({ semester: 2, courses: [deep, none], skip: ['FT5242|Tutorial'] });
    expect(chosenClasses([deep, none], 2, result.assignment).map((c) => c.key)).toEqual(['FT5242|Lecture']);
  });
});

describe('splitKey', () => {
  it('splits a lesson key into code and lesson type', () => {
    expect(splitKey('CS5242|Tutorial')).toEqual({ code: 'CS5242', lessonType: 'Tutorial' });
    expect(splitKey('CS5242')).toEqual({ code: 'CS5242', lessonType: '' });
  });
});
