import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from '../components/ExternalLink';
import { check } from '../lib/clash';
import type { CheckResult, Selection } from '../lib/clash';
import { fitOf } from '../lib/fit';
import type { Fit } from '../lib/fit';
import { MAX_TAKEN, planIsEmpty } from '../lib/plan';
import { buildHash } from '../lib/route';
import { useStore } from '../state/store';
import '../styles/courses.css';
import { CourseCard } from './courses/CourseCard';
import { FilterBar } from './courses/FilterBar';
import {
  buildRow,
  DEFAULT_FILTERS,
  filtersChanged,
  matches,
  PLAN_COURSE_LIMIT,
  sortRows,
  usedTopics,
  wantedCode,
  withPlanClashes,
} from './courses/logic';
import type { Filters } from './courses/logic';
import { PlanStrip } from './courses/PlanStrip';

/** The course catalogue: one card per course in the NUSMods snapshot, with filters for comparing options. */
export function Courses({ code }: { code: string | null }) {
  const {
    catalogue,
    semester,
    courses,
    cards,
    plan,
    planCourses,
    unknownCodes,
    toggleCourse,
    planSaved,
    isTaken,
    toggleTaken,
  } = useStore();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [announcement, setAnnouncement] = useState('');

  const rows = useMemo(
    () => sortRows(catalogue.courses.map((c) => buildRow(c, semester, cards))),
    [catalogue, semester, cards],
  );
  const topics = useMemo(() => usedTopics(rows), [rows]);
  const known = useCallback((c: string) => courses.has(c), [courses]);
  const aliasesOf = useCallback((c: string) => courses.get(c)?.aliases ?? [], [courses]);

  // One check of the plan, then one per course: about a hundred fast calls, redone only when the plan changes.
  const planActive = !planIsEmpty(plan);
  // With nothing left in the plan the fit filter has nothing to test, so it is switched off for real.
  // Otherwise it would count as a set filter while its box shows unticked, and come back by itself later.
  if (!planActive && filters.fits) setFilters((current) => ({ ...current, fits: false }));
  const { planResult, fits } = useMemo(() => {
    const none: { planResult: CheckResult | null; fits: Map<string, Fit> } = { planResult: null, fits: new Map() };
    if (!planActive) return none;
    const base: Selection = {
      semester,
      courses: planCourses,
      blocks: plan.blocks,
      skip: plan.skip,
      pinned: plan.pinned,
    };
    const baseResult = check(base);
    return {
      planResult: baseResult,
      fits: new Map(
        catalogue.courses.map((c) => [c.code, withPlanClashes(fitOf(base, baseResult, c), c.code, baseResult)]),
      ),
    };
  }, [planActive, semester, planCourses, plan.blocks, plan.skip, plan.pinned, catalogue]);

  // The rows are in course-code order already, and filtering keeps that order.
  const visible = useMemo(
    () => rows.filter((row) => matches(row, filters, fits.get(row.course.code))),
    [rows, filters, fits],
  );

  const wanted = wantedCode(code);
  const featured = wanted === null ? undefined : rows.find((row) => row.course.code === wanted.code);
  const featuredCode = featured?.course.code ?? null;
  const missingCode = wanted !== null && !featured ? wanted.code : null;

  // A link to one course lands on its card: bring it into view and move focus to its heading.
  const featuredRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const missingRef = useRef<HTMLParagraphElement>(null);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (featuredCode) {
      const section = featuredRef.current;
      if (section && typeof section.scrollIntoView === 'function') section.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    } else if (missingCode) {
      // A link to a course the snapshot does not hold: the message that says so takes focus, so it is read out.
      missingRef.current?.focus();
    } else if (previous.current) {
      // Back to the full list: the focused card is gone, so hand focus to the page heading.
      pageHeadingRef.current?.focus();
    }
    previous.current = featuredCode ?? missingCode;
  }, [featuredCode, missingCode]);

  // The button that clears the filters disappears once they are clear, so focus moves to the new count.
  const resultRef = useRef<HTMLParagraphElement>(null);
  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    resultRef.current?.focus();
  };

  // Adding or removing a course is said aloud, and focus is never left on a card that has gone.
  const toggled = useRef<string | null>(null);
  const onToggle = useCallback(
    (c: string) => {
      if (toggleCourse(c)) toggled.current = c;
      // The button is disabled on a full plan; this only catches a click that came before it was.
      else setAnnouncement(`${c} not added: your plan holds ${PLAN_COURSE_LIMIT} courses, the most this site keeps.`);
    },
    [toggleCourse],
  );
  // Marking a course as taken is said aloud too. The list is read back from the store, so the words follow the badge.
  const takenToggled = useRef<string | null>(null);
  const onToggleTaken = useCallback(
    (c: string) => {
      if (toggleTaken(c)) takenToggled.current = c;
      else setAnnouncement(`${c} not marked: this site keeps up to ${MAX_TAKEN} courses marked as taken.`);
    },
    [toggleTaken],
  );
  useEffect(() => {
    const c = takenToggled.current;
    if (c === null) return;
    takenToggled.current = null;
    setAnnouncement(isTaken(c) ? `${c} marked as taken.` : `${c} is no longer marked as taken.`);
  }, [isTaken]);

  const planCodes = plan.courses;
  useEffect(() => {
    const c = toggled.current;
    if (c === null) return;
    toggled.current = null;
    const n = planCodes.length;
    const size = `Your plan now has ${n} ${n === 1 ? 'course' : 'courses'}.`;
    setAnnouncement(`${c} ${planCodes.includes(c) ? 'added to' : 'removed from'} your plan. ${size}`);
    // With "No clash with my plan" on, a removed course can leave the list, taking the focused button with it.
    const active = document.activeElement;
    if (active === null || active === document.body) resultRef.current?.focus();
  }, [planCodes]);

  const planFull = plan.courses.length >= PLAN_COURSE_LIMIT;
  const changed = filtersChanged(filters);
  const total = rows.length;
  // Courses NUSMods does not list for the semester. One it lists with no class is not among them.
  const hiddenNotListed = filters.offered ? rows.filter((row) => !row.offering).length : 0;

  return (
    <>
      <header className="co-head">
        <h2 ref={pageHeadingRef} tabIndex={-1}>
          Courses
        </h2>
        <p className="muted">
          {total} courses in the NUSMods snapshot for AY{catalogue.acadYear}. All times are Singapore time. Student
          reviews are on <ExternalLink href="https://nusmods.com">NUSMods</ExternalLink>, and each card links to its
          course page there. This site does not read or summarise them.
        </p>
      </header>

      {wanted !== null ? (
        <div className="co-featured" ref={featuredRef}>
          <p>
            <a href={buildHash('courses')}>Back to all courses</a>
          </p>
          {featured ? (
            <div className="co-featured-card">
              <CourseCard
                key={featured.course.code}
                ref={headingRef}
                row={featured}
                semester={semester}
                fit={fits.get(featured.course.code)}
                inPlan={plan.courses.includes(featured.course.code)}
                taken={isTaken(featured.course.code)}
                planFull={planFull}
                known={known}
                aliasesOf={aliasesOf}
                onToggle={onToggle}
                onToggleTaken={onToggleTaken}
                featured
              />
            </div>
          ) : (
            <p className="status warn co-missing" ref={missingRef} tabIndex={-1}>
              {wanted.shown ? (
                <>
                  No course with that code in the NUSMods snapshot: <span className="code">{wanted.shown}</span>.
                </>
              ) : (
                'No course with that code in the NUSMods snapshot.'
              )}{' '}
              The full list is below.
            </p>
          )}
        </div>
      ) : null}

      <p className="visually-hidden" role="status">
        {announcement}
      </p>

      <section className="co-browse" aria-label="All courses">
        {wanted !== null ? <h3 className="co-browse-head">All courses</h3> : null}
        <PlanStrip
          plan={plan}
          semester={semester}
          result={planResult}
          unknownCodes={unknownCodes}
          known={known}
          aliasesOf={aliasesOf}
        />
        {planSaved ? null : (
          <p className="status warn small">
            This browser is not letting the site save your plan or the courses you marked as taken, so they last until
            you close or reload this page.
          </p>
        )}
        <div className="co-layout">
          <FilterBar
            filters={filters}
            onChange={setFilters}
            topics={topics}
            semester={semester}
            planActive={planActive}
          />

          <div className="co-main">
            <div className="co-result">
              <p ref={resultRef} tabIndex={-1} aria-live="polite" aria-atomic="true">
                <strong>
                  Showing {visible.length} of {total} courses.
                </strong>{' '}
                {hiddenNotListed > 0 ? (
                  <span className="muted">
                    {hiddenNotListed} that NUSMods does not list for Semester {semester}{' '}
                    {hiddenNotListed === 1 ? 'is' : 'are'} hidden.
                  </span>
                ) : null}
              </p>
              {changed > 0 ? (
                <button type="button" className="button" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>

            {visible.length === 0 ? (
              <p className="co-empty">No course matches these filters.</p>
            ) : (
              <ul className="co-list">
                {visible.map((row) => (
                  <li key={row.course.code}>
                    <CourseCard
                      row={row}
                      semester={semester}
                      fit={fits.get(row.course.code)}
                      inPlan={plan.courses.includes(row.course.code)}
                      taken={isTaken(row.course.code)}
                      planFull={planFull}
                      known={known}
                      aliasesOf={aliasesOf}
                      onToggle={onToggle}
                      onToggleTaken={onToggleTaken}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
