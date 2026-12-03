import type { Course, Day, Lesson, Offering, Weeks } from '../lib/types';

export const ALL_WEEKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export function lesson(
  lessonType: string,
  classNo: string,
  day: Day,
  startTime: string,
  endTime: string,
  weeks: Weeks = ALL_WEEKS,
): Lesson {
  return { lessonType, classNo, day, startTime, endTime, weeks, venue: '', size: null };
}

export function course(code: string, lessons: Lesson[], extra: Partial<Offering> = {}, semester: 1 | 2 = 2): Course {
  return {
    code,
    title: `Course ${code}`,
    units: 4,
    level: 5000,
    group: 'elective',
    department: 'Computer Science',
    description: '',
    workload: null,
    prerequisite: null,
    corequisite: null,
    preclusion: null,
    aliases: [],
    gradingBasis: 'Graded',
    offerings: [{ semester, examDate: null, examDuration: null, lessons, ...extra }],
  };
}
