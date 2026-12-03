import { useMemo, useRef, useState } from 'react';
import { offeringFor } from '../../lib/clash';
import { MAX_TAKEN } from '../../lib/plan';
import type { Course } from '../../lib/types';
import { useStore } from '../../state/store';
import { isRepeatClick } from './clicks';
import { CourseSearch } from './CourseSearch';

function byCode(a: Course, b: Course): number {
  return a.code.localeCompare(b.code);
}

/**
 * Section A2: the courses the student took in an earlier semester. Tick boxes
 * for the IT50xx codes NUSMods lists for Semester 1, and the course search for
 * anything else. The list is used only to leave these courses out of the
 * course lists, to say so when one is also in the plan or is paired by NUSMods
 * with a course in it, to show a Taken badge, and to count them apart from the
 * plan beside the rules. It never goes into a
 * plan link. The fold starts closed at every width, so the first thing to do
 * on the page, adding a Semester 2 course, is not below a grid of tick boxes.
 */
export function TakenCourses() {
  const { courses, semester, taken, takenCourses, unknownTaken, isTaken, toggleTaken } = useStore();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [said, setSaid] = useState('');

  const it50xx = useMemo(
    () => [...courses.values()].filter((c) => c.group === 'essential' && offeringFor(c, 1) !== undefined).sort(byCode),
    [courses],
  );
  const others = useMemo(() => {
    const ticks = new Set(it50xx.map((c) => c.code));
    return takenCourses.filter((c) => !ticks.has(c.code));
  }, [it50xx, takenCourses]);
  const available = useMemo(
    () => [...courses.values()].filter((c) => !taken.includes(c.code)).sort(byCode),
    [courses, taken],
  );
  const full = taken.length >= MAX_TAKEN;

  const toggle = (code: string) => {
    const was = isTaken(code);
    if (!toggleTaken(code)) {
      setSaid(`${code} not marked: this site keeps up to ${MAX_TAKEN} courses marked as taken.`);
      return;
    }
    setSaid(was ? `${code} is no longer marked as taken.` : `${code} marked as taken.`);
  };

  const remove = (code: string) => {
    toggleTaken(code);
    setSaid(`${code} is no longer marked as taken.`);
    // The row is about to go, so the focus moves to the section heading.
    headingRef.current?.focus();
  };

  return (
    <section className="pl-section pl-taken no-print" aria-labelledby="pl-taken-heading">
      <div className="pl-head">
        <h3 id="pl-taken-heading" ref={headingRef} tabIndex={-1}>
          Courses you have already taken
        </h3>
        <p className="small muted pl-count">{taken.length === 0 ? 'None marked' : `${taken.length} marked`}</p>
      </div>

      {taken.length > 0 && (
        <p className="small">
          Marked as taken:{' '}
          {taken.map((code, index) => (
            <span key={code}>
              {index === 0 ? '' : index === taken.length - 1 ? ' and ' : ', '}
              <span className="code">{code}</span>
            </span>
          ))}
          .
        </p>
      )}

      <details className="fold pl-fold">
        <summary>{taken.length === 0 ? 'Mark what you took in an earlier semester' : 'Change what is marked'}</summary>
        <div className="pl-taken-body">
          <p className="small muted">
            Courses marked here are left out of the list of other courses below and of the ranked list on Find by topic,
            unless you ask to see them. Once your plan has a course, the counts beside the rules show them apart from
            it. This site does not know your grades, passes or exemptions.
          </p>

          {it50xx.length > 0 && (
            <fieldset className="pl-taken-ticks">
              <legend className="pl-label">IT50xx courses NUSMods lists for Semester 1</legend>
              <div className="pl-taken-grid">
                {it50xx.map((course) => {
                  const on = isTaken(course.code);
                  return (
                    <label key={course.code} className="pl-check pl-taken-option">
                      <input type="checkbox" checked={on} disabled={full && !on} onChange={() => toggle(course.code)} />
                      <span>
                        <span className="code">{course.code}</span> <span className="small">{course.title}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <CourseSearch
            mode="taken"
            available={available}
            inPlan={takenCourses}
            notOffered={[]}
            semester={semester}
            full={full}
            onAdd={(code) => {
              toggleTaken(code);
              setSaid('');
            }}
          />

          {(others.length > 0 || unknownTaken.length > 0) && (
            <ul className="pl-list pl-taken-others" aria-label="Other courses marked as taken">
              {others.map((course) => (
                <li key={course.code} className="pl-block">
                  <p className="pl-block-text">
                    <span className="code">{course.code}</span> {course.title}
                  </p>
                  <RemoveButton code={course.code} onRemove={remove} />
                </li>
              ))}
              {unknownTaken.map((code) => (
                <li key={code} className="pl-block">
                  <p className="pl-block-text">
                    <span className="code">{code}</span>{' '}
                    <span className="pl-text-warn">not in the NUSMods snapshot, so no Units are added.</span>
                  </p>
                  <RemoveButton code={code} onRemove={remove} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <p className="small" role="status">
        {said}
      </p>
    </section>
  );
}

function RemoveButton({ code, onRemove }: { code: string; onRemove: (code: string) => void }) {
  return (
    <button
      type="button"
      className="button quiet small"
      aria-label={`Remove ${code} from the courses marked as taken`}
      onClick={(event) => {
        if (!isRepeatClick(event)) onRemove(code);
      }}
    >
      Remove
    </button>
  );
}
