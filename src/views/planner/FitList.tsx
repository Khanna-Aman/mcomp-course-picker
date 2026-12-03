import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { GroupBadge } from '../../components/GroupBadge';
import { ReportLink } from '../../components/ReportLink';
import type { CheckResult, Selection } from '../../lib/clash';
import { fitOf } from '../../lib/fit';
import type { FitKind } from '../../lib/fit';
import { planIsEmpty } from '../../lib/plan';
import { buildHash } from '../../lib/route';
import type { CourseGroup } from '../../lib/types';
import { useStore } from '../../state/store';
import { MAX_COURSES } from './blocks';
import { isRepeatClick } from './clicks';
import {
  GROUP_LABEL,
  GROUP_ORDER,
  byGroup,
  countFits,
  countKind,
  filterRows,
  fitNotes,
  offeredCourses,
} from './fitRows';
import type { FitFilters, FitRow } from './fitRows';
import { recall, rememberFit } from './viewMemory';
import type { FitMemory } from './viewMemory';

interface Props {
  /** The plan as the clash check sees it. */
  selection: Selection;
  /** check(selection), computed once by the page. */
  result: CheckResult;
  /** True when the plan holds as many courses as a plan can. */
  full: boolean;
  onAdd: (code: string) => void;
}

const TONE: Record<FitKind, string> = {
  fits: 'pl-text-ok',
  clash: 'pl-text-clash',
  'exam-clash': 'pl-text-warn',
  'no-timetable': 'muted',
  'not-offered': 'muted',
  'in-plan': 'muted',
};

function levelOf(value: string): FitFilters['level'] {
  return value === '4000' ? 4000 : value === '5000' ? 5000 : 'all';
}

function groupOf(value: string): FitFilters['group'] {
  return (GROUP_ORDER as readonly string[]).includes(value) ? (value as CourseGroup) : 'all';
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Section F: every other Semester 2 course in the snapshot, with whether it fits beside the plan. */
export function FitList({ selection, result, full, onAdd }: Props) {
  const { plan, courses, semester } = useStore();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** Codes to try to focus after an Add removes its own row, nearest first. */
  const focusNext = useRef<string[] | null>(null);
  // The filters outlive a visit to a course card: see viewMemory.
  const [filters, setFilters] = useState<FitMemory>(() => recall().fit);
  const [added, setAdded] = useState('');
  const { query, group, level } = filters;

  const change = (patch: Partial<FitMemory>) => {
    rememberFit(patch);
    setFilters((f) => ({ ...f, ...patch }));
    // The "added" sentence belongs to the last Add, not to the filter that follows it.
    setAdded('');
  };

  const emptyPlan = planIsEmpty(plan);
  const onlyFit = filters.onlyFit ?? plan.courses.length > 0;

  // About ninety clash checks: recomputed only when the plan or the snapshot changes.
  const rows = useMemo<FitRow[]>(() => {
    const inPlan = new Set(plan.courses);
    return offeredCourses(courses.values(), semester)
      .filter((course) => !inPlan.has(course.code))
      .map((course) => ({ course, fit: fitOf(selection, result, course) }));
  }, [courses, semester, plan.courses, selection, result]);

  const counts = useMemo(() => countFits(rows), [rows]);
  const examOnly = useMemo(() => countKind(rows, 'exam-clash'), [rows]);
  const shown = useMemo(() => filterRows(rows, { query, group, level, onlyFit }), [rows, query, group, level, onlyFit]);
  const grouped = byGroup(shown);

  useEffect(() => {
    const wanted = focusNext.current;
    if (wanted === null) return;
    focusNext.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-add]') ?? [];
    const byCode = new Map([...buttons].map((button) => [button.dataset.add ?? '', button]));
    const target = wanted.map((code) => byCode.get(code)).find((button) => button !== undefined && !button.disabled);
    if (target) target.focus();
    else headingRef.current?.focus();
  }, [plan.courses]);

  const add = (code: string) => {
    const at = shown.findIndex((row) => row.course.code === code);
    const after = shown.slice(at + 1).map((row) => row.course.code);
    const before = shown
      .slice(0, Math.max(at, 0))
      .map((row) => row.course.code)
      .reverse();
    focusNext.current = [...after, ...before];
    setAdded(`${code} added to your plan.`);
    onAdd(code);
  };

  return (
    <section className="pl-section no-print" aria-labelledby="pl-fit-heading">
      <div className="pl-head">
        <h3 id="pl-fit-heading" ref={headingRef} tabIndex={-1}>
          What still fits
        </h3>
      </div>

      <p className="muted">
        {emptyPlan
          ? 'An empty plan clashes with nothing, so every course with a timetable fits. Add a course and this list shows what still fits beside it.'
          : `Every other Semester ${semester} course in this site's snapshot of NUSMods, checked against your plan with the same clash check.`}{' '}
        The snapshot does not hold every course on NUSMods:{' '}
        <a href={buildHash('about')}>the About page says which codes it covers</a>.
      </p>

      <div className="pl-filters">
        <div className="pl-field pl-field-grow">
          <label className="pl-label" htmlFor={`${id}-query`}>
            Search this list
          </label>
          <input
            id={`${id}-query`}
            className="pl-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => change({ query: event.target.value })}
          />
        </div>
        <div className="pl-field">
          <label className="pl-label" htmlFor={`${id}-group`}>
            Course group
          </label>
          <select
            id={`${id}-group`}
            className="pl-select"
            value={group}
            onChange={(event) => change({ group: groupOf(event.target.value) })}
          >
            <option value="all">All groups</option>
            {GROUP_ORDER.map((g) => (
              <option key={g} value={g}>
                {GROUP_LABEL[g]}
              </option>
            ))}
          </select>
        </div>
        <div className="pl-field">
          <label className="pl-label" htmlFor={`${id}-level`}>
            Level
          </label>
          <select
            id={`${id}-level`}
            className="pl-select"
            value={String(level)}
            onChange={(event) => change({ level: levelOf(event.target.value) })}
          >
            <option value="all">All levels</option>
            <option value="4000">Level 4000</option>
            <option value="5000">Level 5000</option>
          </select>
        </div>
        <label className="pl-check pl-filter-check">
          <input type="checkbox" checked={onlyFit} onChange={(event) => change({ onlyFit: event.target.checked })} />
          <span>Only show courses that fit</span>
        </label>
      </div>

      <div className="pl-fit-summary">
        <p className="pl-fit-count" role="status">
          {added ? `${added} ` : ''}
          <strong>
            {/* A plan that already clashes has no course that "fits": the honest count is of those that add nothing. */}
            {counts.fits} of {counts.total} courses {result.conflicts.length > 0 ? 'add no new clash' : 'fit'}.
          </strong>{' '}
          {shown.length} shown.
        </p>
        {(examOnly > 0 || counts.unchecked > 0 || full) && (
          <p className="small muted">
            {examOnly > 0
              ? `${plural(examOnly, 'more course has', 'more courses have')} classes that fit but an exam that overlaps one in your plan${
                  onlyFit ? `: untick the box to see ${examOnly === 1 ? 'it' : 'them'}` : ''
                }. `
              : ''}
            {counts.unchecked > 0 ? `${counts.unchecked} cannot be checked: no timetable on NUSMods. ` : ''}
            {full ? `This planner holds up to ${MAX_COURSES} courses: remove one to add another.` : ''}
          </p>
        )}
      </div>

      <div ref={listRef} className="pl-fit-groups">
        {grouped.length === 0 && (
          <p className="muted">
            No course matches these filters.
            {onlyFit && rows.length > 0 ? ' Untick "Only show courses that fit" to see the ones that clash.' : ''}
          </p>
        )}
        {grouped.map(({ group: g, rows: groupRows }) => (
          <div key={g} className="pl-fit-group">
            <h4>
              {GROUP_LABEL[g]}{' '}
              <span className="pl-fit-n">
                {groupRows.length}
                <span className="visually-hidden"> {groupRows.length === 1 ? 'course' : 'courses'} shown</span>
              </span>
            </h4>
            <ul className="pl-list">
              {groupRows.map(({ course, fit }) => (
                <li key={course.code} className="pl-fit">
                  <span className="code pl-fit-code">{course.code}</span>
                  <span className="pl-fit-title">
                    <a className="pl-tap" href={buildHash('courses', course.code)}>
                      {course.title}
                      {/* The code keeps two courses with one title apart for a screen reader. */}
                      <span className="visually-hidden"> {course.code} course card</span>
                    </a>{' '}
                    <GroupBadge course={course} />
                  </span>
                  <span className={`pl-fit-text small ${TONE[fit.kind]}`}>{fitNotes(fit, emptyPlan)}</span>
                  <button
                    type="button"
                    className="button small pl-fit-add"
                    data-add={course.code}
                    disabled={full}
                    aria-label={`Add ${course.code} to your plan`}
                    onClick={(event) => {
                      if (!isRepeatClick(event)) add(course.code);
                    }}
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="small muted">
        Timetables and exam dates are the ones NUSMods lists.{' '}
        <ReportLink where="the planner list of courses that fit" />
      </p>
    </section>
  );
}
