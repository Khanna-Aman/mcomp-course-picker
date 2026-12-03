/** Shapes shared by the data build script, the clash engine and the UI. */

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export type Day = (typeof DAYS)[number];

export type Semester = 1 | 2;

/** Teaching weeks 1 to 13, as NUSMods numbers them. Recess week has no number. */
export const TEACHING_WEEKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const;

/**
 * NUSMods gives most lessons a list of teaching-week numbers. A few courses
 * (none in scope on 3 Dec 2026) carry a calendar date range instead. The
 * engine treats a date range as "every teaching week" and marks the result
 * as approximate, so it can over-report a clash but never hide one.
 */
export interface WeekRange {
  start: string;
  end: string;
  weekInterval?: number;
  weeks?: number[];
}

export type Weeks = number[] | WeekRange;

export interface Lesson {
  lessonType: string;
  classNo: string;
  day: Day;
  /** 24-hour "HHMM", Singapore time. */
  startTime: string;
  endTime: string;
  weeks: Weeks;
  venue: string;
  size: number | null;
}

export interface Offering {
  semester: Semester;
  /** ISO 8601 instant in UTC, as NUSMods publishes it. Null when no exam is listed. */
  examDate: string | null;
  /** Minutes. */
  examDuration: number | null;
  lessons: Lesson[];
}

export type CourseGroup = 'essential' | 'industry-readiness' | 'elective';

export interface Course {
  code: string;
  title: string;
  units: number;
  level: 4000 | 5000;
  group: CourseGroup;
  department: string;
  description: string;
  /** Weekly hours [lecture, tutorial, lab, project, preparation] when NUSMods lists them. */
  workload: number[] | null;
  prerequisite: string | null;
  corequisite: string | null;
  preclusion: string | null;
  /** Other codes for the same class (for example CS4225 and CS5425). */
  aliases: string[];
  gradingBasis: string | null;
  offerings: Offering[];
}

export interface Catalogue {
  acadYear: string;
  /** ISO 8601 instant of the oldest NUSMods record in this snapshot: the age of the data, not of the build. */
  generatedAt: string;
  source: string;
  courses: Course[];
}

/** A commitment the student adds by hand, such as a job shift or a club. */
export interface BusyBlock {
  id: string;
  label: string;
  day: Day;
  startTime: string;
  endTime: string;
  weeks: number[];
}
