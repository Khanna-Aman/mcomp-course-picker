import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import cardFile from '../data/cards.json';
import { SITE } from '../config';
import type { CardFile } from '../lib/cards';
import { decodePlan, encodePlan, EMPTY_PLAN, planIsEmpty } from '../lib/plan';
import type { Plan } from '../lib/plan';
import { buildHash } from '../lib/route';
import type { Route } from '../lib/route';
import type { Catalogue, Course } from '../lib/types';
import { saveText, storageWorks } from './storage';
import { StoreContext, withCourseToggled } from './store';
import type { Store } from './store';

const PLAN_KEY = 'mcp-plan';
const CARDS = cardFile as CardFile;

function readSaved(): Plan {
  try {
    return decodePlan(window.localStorage.getItem(PLAN_KEY) ?? '');
  } catch {
    return EMPTY_PLAN;
  }
}

/** True when the browser kept the plan. Storage can be blocked (private mode); the plan then lasts for this visit only. */
function save(plan: Plan): boolean {
  return saveText(PLAN_KEY, planIsEmpty(plan) ? null : encodePlan(plan));
}

interface Props {
  catalogue: Catalogue;
  route: Route;
  children: ReactNode;
}

export function StoreProvider({ catalogue, route, children }: Props) {
  const [plan, setPlan] = useState<Plan>(readSaved);
  const [pendingPlan, setPendingPlan] = useState<Plan | null>(null);
  // Asked before the first save, so the first paint does not promise a saved plan the browser refuses.
  const [planSaved, setPlanSaved] = useState(() => storageWorks());
  /** The plan as last committed, so toggleCourse can say whether it will change anything. */
  const latest = useRef(plan);

  // A plan in the link: adopt it when nothing is saved here, otherwise ask first.
  const incomingQuery = route.view === 'planner' ? route.query : '';
  useEffect(() => {
    if (!incomingQuery) return;
    const incoming = decodePlan(incomingQuery);
    window.history.replaceState(null, '', buildHash('planner'));
    if (planIsEmpty(incoming)) return;
    const current = readSaved();
    if (planIsEmpty(current)) {
      setPlanSaved(save(incoming));
      setPlan(incoming);
    } else if (encodePlan(current) !== encodePlan(incoming)) {
      setPendingPlan(incoming);
    }
  }, [incomingQuery]);

  const update = useCallback((change: (plan: Plan) => Plan) => {
    setPlan((current) => change(current));
  }, []);

  // The saved copy follows the plan. Writing here, not inside a state updater, keeps updaters pure.
  useEffect(() => {
    latest.current = plan;
    setPlanSaved(save(plan));
  }, [plan]);

  const toggleCourse = useCallback(
    (code: string) => {
      // The updater decides on the newest plan; the return value answers for the plan last committed.
      update((p) => withCourseToggled(p, code));
      return withCourseToggled(latest.current, code) !== latest.current;
    },
    [update],
  );

  const acceptPending = useCallback(() => {
    if (pendingPlan) setPlan(pendingPlan);
    setPendingPlan(null);
  }, [pendingPlan]);
  const dismissPending = useCallback(() => setPendingPlan(null), []);

  const courses = useMemo(() => new Map(catalogue.courses.map((c) => [c.code, c])), [catalogue]);
  const cards = useMemo(() => new Map(CARDS.cards.map((c) => [c.code, c])), []);

  const store = useMemo<Store>(() => {
    const planCourses = plan.courses.map((code) => courses.get(code)).filter((c): c is Course => c !== undefined);
    return {
      catalogue,
      semester: SITE.semester,
      courses,
      cards,
      plan,
      planCourses,
      unknownCodes: plan.courses.filter((code) => !courses.has(code)),
      update,
      has: (code) => plan.courses.includes(code),
      toggleCourse,
      planSaved,
      pendingPlan,
      acceptPending,
      dismissPending,
    };
  }, [catalogue, courses, cards, plan, update, toggleCourse, planSaved, pendingPlan, acceptPending, dismissPending]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
