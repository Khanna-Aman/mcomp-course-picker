import { useCallback, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { check, lessonGroups } from '../lib/clash';
import type { Selection } from '../lib/clash';
import { buildHash } from '../lib/route';
import { useStore } from '../state/store';
import { BusyBlocks } from './planner/BusyBlocks';
import { MAX_COURSES } from './planner/blocks';
import { ChosenCourses } from './planner/ChosenCourses';
import { chosenClasses } from './planner/classes';
import { FitList } from './planner/FitList';
import { IncomingPlan } from './planner/IncomingPlan';
import { PlanChecks } from './planner/PlanChecks';
import { ShareReset } from './planner/ShareReset';
import { StatusPanel } from './planner/StatusPanel';
import { TakenCourses } from './planner/TakenCourses';
import { verdictOf } from './planner/verdict';
import { recall, rememberWeek } from './planner/viewMemory';
import { WeekView } from './planner/WeekView';
import { clashWeeks, timetableItems } from './planner/weekLayout';
import '../styles/planner.css';

function moveTo(heading: RefObject<HTMLHeadingElement>): void {
  const el = heading.current;
  if (!el) return;
  el.focus({ preventScroll: true });
  // Some browsers have no scrollIntoView on every element; the focus alone is enough there.
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
}

/** The home page: build a Semester 2 timetable and see, week by week, whether it clashes. */
export function Planner() {
  const { plan, planCourses, unknownCodes, courses, semester, update, planSaved: saves } = useStore();
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const weekHeading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState('');

  const selection = useMemo<Selection>(
    () => ({ semester, courses: planCourses, blocks: plan.blocks, skip: plan.skip, pinned: plan.pinned }),
    [semester, planCourses, plan.blocks, plan.skip, plan.pinned],
  );
  const result = useMemo(() => check(selection), [selection]);

  const chosen = useMemo(
    () => chosenClasses(planCourses, semester, result.assignment),
    [planCourses, semester, result.assignment],
  );
  // Lesson types left out of the check, and pins that took a real choice away from it.
  const { skipped, pins } = useMemo(() => {
    const left: string[] = [];
    const held: string[] = [];
    for (const course of planCourses) {
      for (const group of lessonGroups(course, semester)) {
        const name = `${course.code} ${group.lessonType}`;
        if (plan.skip.includes(group.key)) {
          left.push(name);
          continue;
        }
        const pin = Object.prototype.hasOwnProperty.call(plan.pinned, group.key) ? plan.pinned[group.key] : undefined;
        if (pin !== undefined && group.options.length > 1 && group.options.some((o) => o.classNos.includes(pin))) {
          held.push(`${name} class ${pin}`);
        }
      }
    }
    return { skipped: left, pins: held };
  }, [planCourses, semester, plan.skip, plan.pinned]);
  const items = useMemo(
    () => timetableItems(chosen, (code) => courses.get(code)?.group ?? 'elective', plan.blocks),
    [chosen, courses, plan.blocks],
  );
  const verdict = useMemo(
    () =>
      verdictOf({
        courseCount: plan.courses.length,
        unknownCount: unknownCodes.length,
        skippedCount: skipped.length,
        result,
      }),
    [plan.courses.length, unknownCodes.length, skipped.length, result],
  );

  // The week the reader last looked at; otherwise the first week that clashes, if the saved plan has one.
  const [week, setWeekState] = useState(() => recall().week ?? clashWeeks(result.conflicts)[0] ?? 1);
  const setWeek = useCallback((w: number) => {
    rememberWeek(w);
    setWeekState(w);
  }, []);

  const full = plan.courses.length >= MAX_COURSES;
  // Adds, never toggles: a second call for the same course changes nothing.
  const addCourse = useCallback(
    (code: string) => {
      update((p) =>
        p.courses.includes(code) || p.courses.length >= MAX_COURSES ? p : { ...p, courses: [...p.courses, code] },
      );
    },
    [update],
  );
  const showWeek = useCallback(
    (w: number) => {
      setWeek(w);
      moveTo(weekHeading);
    },
    [setWeek],
  );
  const showCheck = useCallback(() => moveTo(statusHeading), []);
  // The banner is gone once the reader has chosen, so the focus goes to the page heading and the choice is said.
  const planChosen = useCallback((message: string) => {
    setNotice(message);
    pageHeading.current?.focus();
  }, []);

  return (
    <div className="pl-page">
      <header className="pl-intro">
        <h2 ref={pageHeading} tabIndex={-1}>
          Plan your Semester {semester} timetable
        </h2>
        <p>
          Add the Semester {semester} courses you are weighing, then read the clash check, week by week. Not sure what
          to add? <a href={buildHash('shortlist')}>Find courses by topic and timing</a>.
        </p>
        <p className="small muted">Timetables are a snapshot from NUSMods; the date is at the foot of the page.</p>
        {!saves && (
          <p className="status warn small">
            This browser is not letting the site save your plan or the courses you marked as taken. They last until you
            close or reload this page. To keep the plan, copy the link under "Share, print or reset". The link does not
            carry the courses marked as taken.
          </p>
        )}
        <p className="small" role="status">
          {notice}
        </p>
      </header>

      <IncomingPlan onChosen={planChosen} />

      <div className="pl-layout">
        <div className="pl-build">
          <ChosenCourses
            chosen={chosen}
            verdict={verdict}
            examOverlaps={result.examClashes.length}
            full={full}
            onAdd={addCourse}
            onShowCheck={showCheck}
          />
          {/* Under the add box, not above it: marking is done once, adding is why the page is open. */}
          <TakenCourses />
          <BusyBlocks />
        </div>
        <div className="pl-view">
          <StatusPanel
            result={result}
            verdict={verdict}
            chosen={chosen}
            skipped={skipped}
            pins={pins}
            onShowWeek={showWeek}
            headingRef={statusHeading}
          />
          <PlanChecks />
          <WeekView
            items={items}
            conflicts={result.conflicts}
            chosen={chosen}
            skipped={skipped}
            noTimetable={result.noTimetable}
            notOffered={result.notOffered}
            week={week}
            onWeek={setWeek}
            headingRef={weekHeading}
          />
        </div>
      </div>

      {/* Before the long list of other courses, so a phone does not have to scroll past it to share or reset. */}
      <ShareReset saves={saves} />
      <FitList selection={selection} result={result} full={full} onAdd={addCourse} />
    </div>
  );
}
