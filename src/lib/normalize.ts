import { DAYS } from './types';
import type { Course, CourseGroup, Day, Lesson, Offering, Weeks } from './types';

/**
 * Turns one NUSMods module record into the smaller Course shape the site uses.
 * Everything is validated on the way in: the API is public and unversioned, so
 * a silent shape change must fail the build instead of shipping wrong times.
 */

export class NormalizeError extends Error {}

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, field: string, code: string): string {
  if (typeof v !== 'string') throw new NormalizeError(`${code}: ${field} is not a string`);
  return v;
}

function optStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function hhmm(v: unknown, field: string, code: string): string {
  const s = str(v, field, code);
  if (!/^([01]\d|2[0-3])[0-5]\d$/.test(s)) throw new NormalizeError(`${code}: ${field} "${s}" is not HHMM`);
  return s;
}

function weeks(v: unknown, code: string): Weeks {
  if (Array.isArray(v)) {
    if (!v.every((n) => Number.isInteger(n) && n >= 1 && n <= 13)) {
      throw new NormalizeError(`${code}: weeks list has a value outside 1 to 13`);
    }
    return [...(v as number[])].sort((a, b) => a - b);
  }
  if (isObject(v) && typeof v.start === 'string' && typeof v.end === 'string') {
    return {
      start: v.start,
      end: v.end,
      ...(typeof v.weekInterval === 'number' ? { weekInterval: v.weekInterval } : {}),
      ...(Array.isArray(v.weeks) ? { weeks: v.weeks as number[] } : {}),
    };
  }
  throw new NormalizeError(`${code}: weeks has an unknown shape`);
}

function lesson(v: unknown, code: string): Lesson {
  if (!isObject(v)) throw new NormalizeError(`${code}: timetable entry is not an object`);
  const day = str(v.day, 'day', code);
  if (!(DAYS as readonly string[]).includes(day)) throw new NormalizeError(`${code}: unknown day "${day}"`);
  const startTime = hhmm(v.startTime, 'startTime', code);
  const endTime = hhmm(v.endTime, 'endTime', code);
  if (endTime <= startTime) throw new NormalizeError(`${code}: lesson ends before it starts`);
  return {
    lessonType: str(v.lessonType, 'lessonType', code),
    classNo: str(v.classNo, 'classNo', code),
    day: day as Day,
    startTime,
    endTime,
    weeks: weeks(v.weeks, code),
    venue: typeof v.venue === 'string' ? v.venue : '',
    size: typeof v.size === 'number' ? v.size : null,
  };
}

const EXAM_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function offering(v: unknown, code: string): Offering | null {
  if (!isObject(v)) throw new NormalizeError(`${code}: semesterData entry is not an object`);
  // NUSMods numbers the regular semesters 1 and 2 and the special terms 3 and 4.
  if (v.semester !== 1 && v.semester !== 2 && v.semester !== 3 && v.semester !== 4) {
    throw new NormalizeError(`${code}: semester ${JSON.stringify(v.semester)} is not 1 to 4`);
  }
  if (!Array.isArray(v.timetable)) throw new NormalizeError(`${code}: timetable is not a list`);
  // The site covers regular semesters only.
  if (v.semester === 3 || v.semester === 4) return null;
  let examDate = optStr(v.examDate);
  if (examDate !== null) {
    // The time zone must be explicit, or the shown time would depend on the reader's clock.
    if (!EXAM_INSTANT.test(examDate) || Number.isNaN(Date.parse(examDate))) {
      throw new NormalizeError(`${code}: examDate "${examDate}" is not an instant with a time zone`);
    }
    examDate = new Date(Date.parse(examDate)).toISOString();
  }
  const duration = v.examDuration;
  return {
    semester: v.semester,
    examDate,
    examDuration: typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : null,
    lessons: v.timetable.map((l) => lesson(l, code)),
  };
}

export function levelOf(code: string): 4000 | 5000 | null {
  const digit = /^[A-Z]{2,3}(\d)/.exec(code)?.[1];
  if (digit === '4') return 4000;
  if (digit === '5') return 5000;
  return null;
}

export function groupOf(code: string): CourseGroup | null {
  if (/^IT5100[A-Z]$/.test(code)) return 'industry-readiness';
  if (/^IT50\d\d$/.test(code)) return 'essential';
  if (/^(CS|IS)[45]\d{3}[A-Z]?$/.test(code)) return 'elective';
  return null;
}

export function normalizeModule(raw: unknown): Course {
  if (!isObject(raw)) throw new NormalizeError('module record is not an object');
  const code = str(raw.moduleCode, 'moduleCode', '?');
  const group = groupOf(code);
  const level = levelOf(code);
  if (group === null || level === null) throw new NormalizeError(`${code}: not a course this site covers`);
  const units = Number(raw.moduleCredit);
  if (!Number.isFinite(units) || units <= 0) throw new NormalizeError(`${code}: moduleCredit is not a number`);
  if (!Array.isArray(raw.semesterData)) throw new NormalizeError(`${code}: semesterData is missing`);
  const offerings = raw.semesterData
    .map((s) => offering(s, code))
    .filter((o): o is Offering => o !== null)
    .sort((a, b) => a.semester - b.semester);
  if (new Set(offerings.map((o) => o.semester)).size !== offerings.length) {
    throw new NormalizeError(`${code}: a semester is listed twice`);
  }
  const workload =
    Array.isArray(raw.workload) && raw.workload.every((n) => typeof n === 'number') ? (raw.workload as number[]) : null;
  return {
    code,
    title: str(raw.title, 'title', code),
    units,
    level,
    group,
    department: typeof raw.department === 'string' ? raw.department : '',
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    workload,
    prerequisite: optStr(raw.prerequisite),
    corequisite: optStr(raw.corequisite),
    preclusion: optStr(raw.preclusion),
    aliases: Array.isArray(raw.aliases) ? raw.aliases.filter((a): a is string => typeof a === 'string').sort() : [],
    gradingBasis: optStr(raw.gradingBasisDescription),
    offerings,
  };
}
