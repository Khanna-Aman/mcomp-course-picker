import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import cardFile from '../data/cards.json';
import { SITE } from '../config';
import type { CardFile } from '../lib/cards';
import {
  decodePlan,
  decodeTaken,
  encodePlan,
  encodeTaken,
  EMPTY_PLAN,
  planIsEmpty,
  withTakenToggled,
} from '../lib/plan';
import type { Plan } from '../lib/plan';
import { buildHash } from '../lib/route';
import type { Route } from '../lib/route';
import type { Catalogue, Course } from '../lib/types';
import { saveText, storageWorks } from './storage';
import { StoreContext, withCourseToggled } from './store';
import type { Store } from './store';

const PLAN_KEY = 'mcp-plan';
/** The courses marked as taken. A key of its own, so nothing that reads or writes a plan can reach it. */
const TAKEN_KEY = 'mcp-taken';
const CARDS = cardFile as CardFile;

function readSaved(): Plan {
  try {
    return decodePlan(window.localStorage.getItem(PLAN_KEY) ?? '');
  } catch {
    return EMPTY_PLAN;
  }
}

function readTaken(): readonly string[] {
  try {
    return decodeTaken(window.localStorage.getItem(TAKEN_KEY) ?? '');
  } catch {
    return [];
  }
}

/** True when the browser kept the plan. Storage can be blocked (private mode); the plan then lasts for this visit only. */
function save(plan: Plan): boolean {
  return saveText(PLAN_KEY, planIsEmpty(plan) ? null : encodePlan(plan));
}

function saveTaken(taken: readonly string[]): boolean {
  return saveText(TAKEN_KEY, taken.length === 0 ? null : encodeTaken(taken));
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
  const [taken, setTaken] = useState<readonly string[]>(readTaken);
  const [takenSaved, setTakenSaved] = useState(true);
  const latestTaken = useRef(taken);

  // A plan in the link: adopt it when nothing is saved here, otherwise ask first. The taken list is not in a link.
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

  useEffect(() => {
    latestTaken.current = taken;
    setTakenSaved(saveTaken(taken));
  }, [taken]);

  // Another tab changed the list: take its copy, so the next change here does not write over what was marked there.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TAKEN_KEY && event.key !== null) return;
      const stored = readTaken();
      setTaken((current) => (encodeTaken(current) === encodeTaken(stored) ? current : stored));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleCourse = useCallback(
    (code: string) => {
      // The updater decides on the newest plan; the return value answers for the plan last committed.
      update((p) => withCourseToggled(p, code));
      return withCourseToggled(latest.current, code) !== latest.current;
    },
    [update],
  );

  // Stable while the list is unchanged, so lists that depend on it are not rebuilt for nothing.
  const isTaken = useCallback((code: string) => taken.includes(code), [taken]);

  const toggleTaken = useCallback((code: string) => {
    setTaken((current) => withTakenToggled(current, code));
    return withTakenToggled(latestTaken.current, code) !== latestTaken.current;
  }, []);

  const acceptPending = useCallback(() => {
    if (pendingPlan) setPlan(pendingPlan);
    setPendingPlan(null);
  }, [pendingPlan]);
  const dismissPending = useCallback(() => setPendingPlan(null), []);

  const courses = useMemo(() => new Map(catalogue.courses.map((c) => [c.code, c])), [catalogue]);
  const cards = useMemo(() => new Map(CARDS.cards.map((c) => [c.code, c])), []);

  const store = useMemo<Store>(() => {
    const planCourses = plan.courses.map((code) => courses.get(code)).filter((c): c is Course => c !== undefined);
    const takenCourses = taken.map((code) => courses.get(code)).filter((c): c is Course => c !== undefined);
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
      taken,
      takenCourses,
      unknownTaken: taken.filter((code) => !courses.has(code)),
      isTaken,
      toggleTaken,
      planSaved: planSaved && takenSaved,
      pendingPlan,
      acceptPending,
      dismissPending,
    };
  }, [
    catalogue,
    courses,
    cards,
    plan,
    update,
    toggleCourse,
    taken,
    isTaken,
    toggleTaken,
    planSaved,
    takenSaved,
    pendingPlan,
    acceptPending,
    dismissPending,
  ]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
