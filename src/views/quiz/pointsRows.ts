import { MAX_OTHER_TOPICS, POINTS } from '../../lib/quiz';

/**
 * The rows of the "How the points work" table. The numbers are read from
 * POINTS, never typed here, and the Record type below fails the build if a
 * new entry in POINTS has no explanation.
 */

export type PointKey = keyof typeof POINTS;

export type DataSource = 'tags' | 'timetable' | 'exam';

export const SOURCE_TEXT: Record<DataSource, string> = {
  tags: 'Topic tags written for this site',
  timetable: 'NUSMods timetable',
  exam: 'NUSMods exam dates',
};

interface Explanation {
  question: string;
  earns: string;
  source: DataSource;
  /** True when the points can be earned more than once. */
  each?: boolean;
}

const EXPLAIN: Record<PointKey, Explanation> = {
  mainTopic: {
    question: 'Topics',
    earns: 'A topic you ticked is the first topic the course lists, which counts as its main topic.',
    source: 'tags',
  },
  otherTopic: {
    question: 'Topics',
    earns: `Each other topic you ticked that the course lists, for at most ${MAX_OTHER_TOPICS} of them.`,
    source: 'tags',
    each: true,
  },
  time: {
    question: 'Lecture time',
    earns:
      'At least one lecture starts when you asked: 1800 or later for evening, before 1800 for daytime. Sectional and seminar-style classes count as lectures. A course with none of these is judged on all its classes.',
    source: 'timetable',
  },
  exam: {
    question: 'Final exam',
    earns: 'You prefer none, and NUSMods lists class times but no final exam for the course.',
    source: 'exam',
  },
  freeDay: {
    question: 'Days to keep free',
    earns:
      'The course can be taken with no class on any day you ticked. This is one answer, however many days you tick.',
    source: 'timetable',
  },
};

export interface PointsRow {
  key: PointKey;
  question: string;
  earns: string;
  points: number;
  each: boolean;
  source: string;
}

export function pointsRows(): PointsRow[] {
  return (Object.keys(POINTS) as PointKey[]).map((key) => {
    const e = EXPLAIN[key];
    return {
      key,
      question: e.question,
      earns: e.earns,
      points: POINTS[key],
      each: e.each === true,
      source: SOURCE_TEXT[e.source],
    };
  });
}
