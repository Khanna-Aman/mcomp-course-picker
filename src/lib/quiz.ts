import { DAYS, TEACHING_WEEKS } from './types';
import type { BusyBlock, Course, Day, Semester } from './types';
import { TOPICS } from './cards';
import type { Card, Topic } from './cards';
import { check, offeringFor } from './clash';

/**
 * The preference quiz. There is no model and no hidden weighting: every
 * answer adds the points in POINTS when a course matches it, and the result
 * lists each reason a course matched, missed or could not be judged. A course
 * is never given points from missing data. The answers are judged from this
 * site's topic tags and from the NUSMods timetable and exam dates only.
 */

export const POINTS = {
  mainTopic: 3,
  otherTopic: 2,
  time: 2,
  exam: 2,
  freeDay: 1,
} as const;

/** Besides its main topic, a course scores for at most this many further matching topics. */
export const MAX_OTHER_TOPICS = 2;

export interface Answers {
  topics: Topic[];
  /** When the lectures should be. */
  time: 'evening' | 'daytime' | 'any';
  exam: 'none' | 'any';
  /** Days the student wants no class on. */
  freeDays: Day[];
  /** Leave level-4000 courses out (only two may count toward the degree). */
  level5000Only: boolean;
}

export const NO_ANSWERS: Answers = {
  topics: [],
  time: 'any',
  exam: 'any',
  freeDays: [],
  level5000Only: false,
};

export type ReasonKind = 'matched' | 'missed' | 'unknown';

export interface Reason {
  kind: ReasonKind;
  points: number;
  text: string;
}

export interface Ranked {
  code: string;
  points: number;
  reasons: Reason[];
}

const LECTURE_TYPES = new Set(['Lecture', 'Sectional Teaching', 'Seminar-Style Module Class', 'Packaged Lecture']);

function lectureFacts(course: Course, semester: Semester) {
  const offering = offeringFor(course, semester);
  const lessons = offering?.lessons ?? [];
  const lectures = lessons.filter((l) => LECTURE_TYPES.has(l.lessonType));
  const basis = lectures.length ? lectures : lessons;
  return {
    offered: offering !== undefined,
    hasTimetable: lessons.length > 0,
    /** What the reasons call the lessons judged: "class" when the course has no lecture-type lesson. */
    noun: lectures.length ? 'lecture' : 'class',
    evening: basis.some((l) => Number(l.startTime) >= 1800),
    daytime: basis.some((l) => Number(l.startTime) < 1800),
    hasExam: Boolean(offering?.examDate),
  };
}

function dayBlock(day: Day): BusyBlock {
  return { id: `free-${day}`, label: day, day, startTime: '0000', endTime: '2359', weeks: [...TEACHING_WEEKS] };
}

/**
 * Which of the days the student keeps free does this course need? Asked of the
 * clash engine, so alternative lecture groups, tutorials and labs all count,
 * and a day is only "needed" when no choice of classes avoids it.
 */
function neededDays(
  course: Course,
  semester: Semester,
  freeDays: readonly Day[],
): { fits: boolean; days: Day[]; each: boolean } {
  const days = [...new Set(freeDays)].sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
  if (check({ semester, courses: [course], blocks: days.map(dayBlock) }).fits) {
    return { fits: true, days: [], each: false };
  }
  // Each of these days is unavoidable on its own, so the course needs a class on every one of them.
  const alone = days.filter((d) => !check({ semester, courses: [course], blocks: [dayBlock(d)] }).fits);
  if (alone.length > 0) return { fits: false, days: alone, each: true };
  // No single day is unavoidable, so the days cannot all be kept free together.
  // Name only the ones the course has a class on: a class must fall on one of those.
  const classDays = new Set(offeringFor(course, semester)?.lessons.map((l) => l.day) ?? []);
  const withClass = days.filter((d) => classDays.has(d));
  return { fits: false, days: withClass.length ? withClass : days, each: false };
}

/** "Mon", "Mon and Tue", "Mon, Tue and Fri". */
function andList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function answered(a: Answers): boolean {
  return a.topics.length > 0 || a.time !== 'any' || a.exam !== 'any' || a.freeDays.length > 0;
}

/** `card` is the course's own card: its topic tags. Everything else is read from the NUSMods timetable. */
export function score(course: Course, card: Card | undefined, answers: Answers, semester: Semester): Ranked {
  const reasons: Reason[] = [];
  const add = (kind: ReasonKind, points: number, text: string) => reasons.push({ kind, points, text });
  const facts = lectureFacts(course, semester);

  const wanted = [...new Set(answers.topics)];
  if (wanted.length > 0) {
    const tags = [...new Set(card?.topics ?? [])];
    // The course's own order decides which match is the main one. Beyond the
    // main topic, at most MAX_OTHER_TOPICS further matches score.
    const hits = tags.filter((t) => wanted.includes(t));
    if (hits.length === 0) {
      add('missed', 0, 'None of your topics');
    } else {
      let others = 0;
      for (const t of hits) {
        if (tags[0] === t) add('matched', POINTS.mainTopic, `${TOPICS[t]} (main topic)`);
        else if (others < MAX_OTHER_TOPICS) {
          others += 1;
          add('matched', POINTS.otherTopic, TOPICS[t]);
        } else {
          // Listed, so every match shows, but worth nothing past the cap.
          add('matched', 0, `${TOPICS[t]} (no points: only ${MAX_OTHER_TOPICS} further topics score)`);
        }
      }
    }
  }

  if (answers.time !== 'any') {
    if (!facts.hasTimetable) add('unknown', 0, 'No timetable on NUSMods');
    else if (answers.time === 'evening' ? facts.evening : facts.daytime) {
      add('matched', POINTS.time, `Has ${answers.time === 'evening' ? 'an evening' : 'a daytime'} ${facts.noun}`);
    } else {
      add('missed', 0, `Every ${facts.noun} starts ${answers.time === 'evening' ? 'before 1800' : 'at 1800 or later'}`);
    }
  }

  if (answers.exam === 'none') {
    if (!facts.offered) add('unknown', 0, 'Not offered this semester');
    // With no timetable listed, an empty exam field is missing data, not a listing of no exam.
    else if (!facts.hasTimetable && !facts.hasExam) add('unknown', 0, 'No timetable or exam on NUSMods');
    else if (facts.hasExam) add('missed', 0, 'NUSMods lists a final exam');
    else add('matched', POINTS.exam, 'No final exam listed on NUSMods');
  }

  if (answers.freeDays.length > 0) {
    if (!facts.hasTimetable) add('unknown', 0, 'No timetable on NUSMods');
    else {
      const need = neededDays(course, semester, answers.freeDays);
      if (need.fits) add('matched', POINTS.freeDay, 'Can be taken with no class on the days you keep free');
      else {
        const names = need.days.map((d) => d.slice(0, 3));
        const joined = need.each ? andList(names) : names.join(' or ');
        add('missed', 0, `Needs a class on ${joined}`);
      }
    }
  }

  return { code: course.code, points: reasons.reduce((sum, r) => sum + r.points, 0), reasons };
}

/** Courses offered in the semester, best match first. Ties keep course-code order. */
export function rank(
  courses: readonly Course[],
  cards: ReadonlyMap<string, Card>,
  answers: Answers,
  semester: Semester,
): Ranked[] {
  return courses
    .filter((c) => offeringFor(c, semester) !== undefined)
    .filter((c) => !(answers.level5000Only && c.level === 4000))
    .map((c) => score(c, cards.get(c.code), answers, semester))
    .sort((a, b) => b.points - a.points || a.code.localeCompare(b.code));
}

/** The most points any course could reach with these answers. */
export function maxPoints(answers: Answers): number {
  let total = 0;
  const topics = new Set(answers.topics).size;
  if (topics > 0) total += POINTS.mainTopic + POINTS.otherTopic * Math.min(topics - 1, MAX_OTHER_TOPICS);
  if (answers.time !== 'any') total += POINTS.time;
  if (answers.exam !== 'any') total += POINTS.exam;
  if (answers.freeDays.length > 0) total += POINTS.freeDay;
  return total;
}
