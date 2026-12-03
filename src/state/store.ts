import { createContext, useContext } from 'react';
import type { Card } from '../lib/cards';
import { MAX_COURSES } from '../lib/plan';
import type { Plan } from '../lib/plan';
import type { Catalogue, Course, Semester } from '../lib/types';

/**
 * Everything the views share: the timetable snapshot, the course cards, the
 * student's working plan and the courses they marked as taken. Both are kept
 * in localStorage on this device and nowhere else. A plan arriving in a link
 * never silently replaces a saved one, and never touches the taken list.
 */
export interface Store {
  catalogue: Catalogue;
  semester: Semester;
  /** Every course in the snapshot, by code. */
  courses: ReadonlyMap<string, Course>;
  /** The topic tags of each course, by code. */
  cards: ReadonlyMap<string, Card>;
  plan: Plan;
  /** The plan's courses that exist in the snapshot, in the order they were added. */
  planCourses: Course[];
  /** Codes in the plan that the snapshot does not hold (a stale link, or a course NUSMods dropped). */
  unknownCodes: string[];
  update: (change: (plan: Plan) => Plan) => void;
  has: (code: string) => boolean;
  /**
   * Adds the course, or removes it together with its pins and skips. A plan
   * that already holds MAX_COURSES refuses one more: the call then changes
   * nothing and returns false.
   */
  toggleCourse: (code: string) => boolean;
  /**
   * Codes the student marked as taken in an earlier semester, in the order
   * they were marked. Kept in this browser beside the plan, never in a plan
   * link, and never changed by opening one. The site knows nothing more about
   * them: not the grade, not whether a course counted.
   */
  taken: readonly string[];
  /** The taken courses that exist in the snapshot, in the order they were marked. */
  takenCourses: Course[];
  /** Taken codes the snapshot does not hold. They are kept and shown as codes, with no Units. */
  unknownTaken: string[];
  isTaken: (code: string) => boolean;
  /** Marks or unmarks one course. A list that holds MAX_TAKEN refuses one more: the call then changes nothing and returns false. */
  toggleTaken: (code: string) => boolean;
  /**
   * True only when the last save really stored the plan and the taken list
   * in this browser. False when storage is refused or throws: they then last
   * for this visit only, and the pages say so.
   */
  planSaved: boolean;
  /** A plan that arrived in a link while a different plan was already saved here. */
  pendingPlan: Plan | null;
  acceptPending: () => void;
  dismissPending: () => void;
}

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}

/** The plan with the course added, or without it if it was there. A full plan gets no new course. */
export function withCourseToggled(plan: Plan, code: string): Plan {
  if (plan.courses.includes(code)) return withoutCourse(plan, code);
  if (plan.courses.length >= MAX_COURSES) return plan;
  return { ...plan, courses: [...plan.courses, code] };
}

/** The plan without one course, its pins and its skips. */
export function withoutCourse(plan: Plan, code: string): Plan {
  const prefix = `${code}|`;
  return {
    ...plan,
    courses: plan.courses.filter((c) => c !== code),
    pinned: Object.fromEntries(Object.entries(plan.pinned).filter(([key]) => !key.startsWith(prefix))),
    skip: plan.skip.filter((key) => !key.startsWith(prefix)),
  };
}
