import { useId, useMemo, useRef } from 'react';
import { GroupBadge } from '../../components/GroupBadge';
import { ReportLink } from '../../components/ReportLink';
import { TakenBadge } from '../../components/TakenBadge';
import { offeringFor } from '../../lib/clash';
import { buildHash } from '../../lib/route';
import type { Course, Semester } from '../../lib/types';
import { useStore, withoutCourse } from '../../state/store';
import { classWord, groupViews, meetingText, pinnedOption } from './classes';
import type { ChosenClass, GroupView } from './classes';
import { isRepeatClick } from './clicks';
import { CourseSearch } from './CourseSearch';
import { offeredCourses } from './fitRows';
import type { Verdict } from './verdict';

interface Props {
  /** The class the checker used for each lesson type. */
  chosen: readonly ChosenClass[];
  verdict: Verdict;
  examOverlaps: number;
  /** True when the plan holds as many courses as a plan can. */
  full: boolean;
  onAdd: (code: string) => void;
  onShowCheck: () => void;
}

interface LessonRowProps {
  group: GroupView;
  pin: string | undefined;
  skipped: boolean;
  used: ChosenClass | undefined;
  hintId: string;
  onPin: (classNo: string) => void;
  onSkip: () => void;
}

function LessonRow({ group, pin, skipped, used, hintId, onPin, onSkip }: LessonRowProps) {
  const id = useId();
  const skipBox = useRef<HTMLInputElement>(null);
  const pinnedTo = pinnedOption(group, pin);
  const stale = pin !== undefined && pinnedTo === null;
  const only = group.options.length === 1 ? group.options[0] : null;
  const name = `${group.code} ${group.lessonType}`;

  return (
    <div className="pl-lesson">
      {only ? (
        <span className="pl-lesson-type">{group.lessonType}</span>
      ) : (
        <label className="pl-lesson-type" htmlFor={id}>
          <span className="visually-hidden">{group.code} </span>
          {group.lessonType}
        </label>
      )}
      <div className="pl-lesson-body">
        {only ? (
          <p className="small">
            {only.label}.{' '}
            <span className="muted">
              {only.classNos.length > 1
                ? 'NUSMods lists these classes at the same time.'
                : 'The only class NUSMods lists.'}
            </span>
          </p>
        ) : (
          <>
            <select
              id={id}
              className="pl-select"
              value={pinnedTo?.value ?? ''}
              onChange={(event) => onPin(event.target.value)}
            >
              <option value="">Let the check pick</option>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {!skipped && pinnedTo && <p className="small muted">Pinned by you.</p>}
            {!skipped && !pinnedTo && used && (
              <p className="small muted">
                The check picked {classWord(used.classNos)}: {meetingText(used.lessons)}. Choose a class above to check
                a different one.
              </p>
            )}
          </>
        )}
        {stale && (
          <p className="small pl-text-warn">
            Your pin on class {pin} was ignored: the NUSMods snapshot has no such class.{' '}
            <button
              type="button"
              className="pl-linkish"
              aria-label={`Remove the pin on ${name}`}
              onClick={() => {
                onPin('');
                // This sentence goes with the pin, so the focus moves to the next control in the row.
                skipBox.current?.focus();
              }}
            >
              Remove this pin
            </button>
          </p>
        )}
        <label className="pl-check small">
          <input ref={skipBox} type="checkbox" checked={skipped} aria-describedby={hintId} onChange={onSkip} />
          <span>
            Leave this out of the clash check<span className="visually-hidden">: {name}</span>
          </span>
        </label>
        {skipped && <p className="small pl-text-warn">Left out. The check ignores this lesson.</p>}
      </div>
    </div>
  );
}

interface EntryProps {
  course: Course;
  /** True when the student marked this course as taken in an earlier semester. */
  taken: boolean;
  semester: Semester;
  pinned: Readonly<Record<string, string>>;
  skip: readonly string[];
  usedByKey: ReadonlyMap<string, ChosenClass>;
  hintId: string;
  onPin: (key: string, classNo: string) => void;
  onSkip: (key: string) => void;
  onRemove: (code: string) => void;
}

function CourseEntry({
  course,
  taken,
  semester,
  pinned,
  skip,
  usedByKey,
  hintId,
  onPin,
  onSkip,
  onRemove,
}: EntryProps) {
  const groups = useMemo(() => groupViews(course, semester), [course, semester]);
  const offered = offeringFor(course, semester) !== undefined;

  return (
    <li className="pl-course">
      <div className="pl-course-head">
        <p className="pl-course-name">
          <span className="code marked">{course.code}</span> <span>{course.title}</span>
        </p>
        <button
          type="button"
          className="button quiet small"
          aria-label={`Remove ${course.code}`}
          onClick={(event) => {
            if (!isRepeatClick(event)) onRemove(course.code);
          }}
        >
          Remove
        </button>
      </div>
      <div className="row small">
        <GroupBadge course={course} />
        {taken ? <TakenBadge /> : null}
        <a className="pl-tap" href={buildHash('courses', course.code)}>
          Course card<span className="visually-hidden"> for {course.code}</span>
        </a>
      </div>
      {!offered && (
        <p className="small pl-text-warn">
          NUSMods lists no Semester {semester} class for this course. The clash check leaves it out.
        </p>
      )}
      {offered && groups.length === 0 && (
        <p className="small pl-text-warn">No timetable on NUSMods. The clash check cannot cover this course.</p>
      )}
      {groups.length > 0 && (
        <div className="pl-lessons">
          {groups.map((group) => (
            <LessonRow
              key={group.key}
              group={group}
              pin={Object.prototype.hasOwnProperty.call(pinned, group.key) ? pinned[group.key] : undefined}
              skipped={skip.includes(group.key)}
              used={usedByKey.get(group.key)}
              hintId={hintId}
              onPin={(classNo) => onPin(group.key, classNo)}
              onSkip={() => onSkip(group.key)}
            />
          ))}
        </div>
      )}
    </li>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Section B: the search box, the chosen courses and the class of each lesson type. */
export function ChosenCourses({ chosen, verdict, examOverlaps, full, onAdd, onShowCheck }: Props) {
  const { plan, planCourses, unknownCodes, courses, semester, update, isTaken } = useStore();
  const hintId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const { available, notOffered } = useMemo(() => {
    const all = [...courses.values()];
    const inPlan = new Set(plan.courses);
    return {
      available: offeredCourses(all, semester).filter((c) => !inPlan.has(c.code)),
      notOffered: all.filter((c) => offeringFor(c, semester) === undefined),
    };
  }, [courses, semester, plan.courses]);

  const usedByKey = useMemo(() => new Map(chosen.map((c) => [c.key, c])), [chosen]);
  const units = planCourses.reduce((sum, c) => sum + c.units, 0);
  const hasLessons = planCourses.some((c) => (offeringFor(c, semester)?.lessons.length ?? 0) > 0);

  const remove = (code: string) => {
    // Removes, never toggles: a second call for the same course changes nothing.
    update((p) => withoutCourse(p, code));
    // The row is about to go, so the focus moves to the section heading.
    headingRef.current?.focus();
  };

  const pin = (key: string, classNo: string) => {
    update((p) => {
      const pinned = { ...p.pinned };
      if (classNo) pinned[key] = classNo;
      else delete pinned[key];
      return { ...p, pinned };
    });
  };

  const skip = (key: string) => {
    update((p) => ({ ...p, skip: p.skip.includes(key) ? p.skip.filter((k) => k !== key) : [...p.skip, key] }));
  };

  const empty = plan.courses.length === 0;

  return (
    <section className="pl-section" aria-labelledby="pl-courses-heading">
      <div className="pl-head">
        <h3 id="pl-courses-heading" ref={headingRef} tabIndex={-1}>
          Your courses
        </h3>
        {!empty && (
          <p className="small muted pl-count">
            {plural(units, 'unit', 'units')} across {plural(planCourses.length, 'course', 'courses')}
            {unknownCodes.length > 0 ? `, ${plural(unknownCodes.length, 'code', 'codes')} not counted` : ''}
          </p>
        )}
      </div>

      <CourseSearch
        available={available}
        inPlan={planCourses}
        notOffered={notOffered}
        semester={semester}
        full={full}
        onAdd={onAdd}
        isTaken={isTaken}
      />

      {empty ? null : (
        <>
          <p className="pl-brief small">
            Clash check:{' '}
            <strong className={`pl-tone-${verdict.kind}`}>
              {verdict.kind === 'fits' && verdict.covered ? 'no clashes' : verdict.heading.toLowerCase()}
            </strong>
            {examOverlaps > 0 ? `, ${plural(examOverlaps, 'exam overlap', 'exam overlaps')}` : ''}.{' '}
            <button type="button" className="pl-linkish" onClick={onShowCheck}>
              Go to the clash check
            </button>
          </p>

          {unknownCodes.length > 0 && (
            <ul className="pl-list pl-unknown">
              {unknownCodes.map((code) => (
                <li key={code} className="pl-course">
                  <div className="pl-course-head">
                    <p className="pl-course-name">
                      <span className="code marked">{code}</span>{' '}
                      <span className="pl-text-warn">not in the NUSMods snapshot. It is not checked or counted.</span>
                    </p>
                    <button
                      type="button"
                      className="button quiet small"
                      aria-label={`Remove ${code}`}
                      onClick={(event) => {
                        if (!isRepeatClick(event)) remove(code);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {planCourses.length > 0 && (
            <ul className="pl-list">
              {planCourses.map((course) => (
                <CourseEntry
                  key={course.code}
                  course={course}
                  taken={isTaken(course.code)}
                  semester={semester}
                  pinned={plan.pinned}
                  skip={plan.skip}
                  usedByKey={usedByKey}
                  hintId={hintId}
                  onPin={pin}
                  onSkip={skip}
                  onRemove={remove}
                />
              ))}
            </ul>
          )}

          <div className="pl-foot small muted">
            {/* The hint stays in the page whenever a checkbox points at it. */}
            <p id={hintId} hidden={!hasLessons}>
              The check ignores a lesson you leave out.{' '}
              <a href={buildHash('rules', 'structure-attendance')}>What a public page says about attendance</a>
            </p>
            <p>
              Class times are the ones NUSMods lists. <ReportLink where="the planner class list" />
            </p>
          </div>
        </>
      )}
    </section>
  );
}
