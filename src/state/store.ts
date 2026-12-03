import { createContext, useContext } from 'react';
import type { Card } from '../lib/cards';
import { MAX_COURSES } from '../lib/plan';
import type { Plan } from '../lib/plan';
import type { Catalogue, Course, Semester } from '../lib/types';

/**
 * Everything the views share: the timetable snapshot, the course cards and the
 * student's working plan. The plan is kept in localStorage on this device and
 * nowhere else. A plan arriving in a link never silently replaces a saved one.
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
   * True only when the last save really stored the plan in this browser.
   * False when storage is refused or throws: the plan then lasts for this
   * visit only, and the pages say so.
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
