import { forwardRef, memo, useId, useState } from 'react';
import { CourseNotes } from '../../components/CourseNotes';
import { ExternalLink } from '../../components/ExternalLink';
import { GroupBadge } from '../../components/GroupBadge';
import { ReportLink } from '../../components/ReportLink';
import { Sourced } from '../../components/Sourced';
import { TakenBadge } from '../../components/TakenBadge';
import { nusmodsCourseUrl, TOPICS } from '../../lib/cards';
import type { ExamClash } from '../../lib/clash';
import { examFactIds } from '../../lib/facts';
import { describeConflict, sameClassText } from '../../lib/fit';
import type { Fit } from '../../lib/fit';
import { examStart, examWindow } from '../../lib/format';
import { buildHash } from '../../lib/route';
import type { Offering, Semester } from '../../lib/types';
import { meetParts, ownClashNote, PLAN_COURSE_LIMIT, timetable, workloadRows } from './logic';
import type { Row } from './logic';

interface Props {
  row: Row;
  semester: Semester;
  /** The course's fit against the plan. Undefined when the plan is empty. */
  fit: Fit | undefined;
  inPlan: boolean;
  /** True when the student marked the course as taken in an earlier semester. */
  taken: boolean;
  /** True when the plan already holds as many courses as it can keep. */
  planFull: boolean;
  known: (code: string) => boolean;
  /** The other codes NUSMods lists for a course's class, so an overlap between two codes of one class says so. */
  aliasesOf: (code: string) => readonly string[];
  onToggle: (code: string) => void;
  onToggleTaken: (code: string) => void;
  /** The card opened by a link to one course: details start open and the heading can take focus. */
  featured?: boolean;
}

/**
 * A meeting time in monospace. Short pieces ("Mon 1830 to 2030," and "every week")
 * stay whole, so a narrow screen breaks the line between them and not inside one.
 */
function Times({ text }: { text: string }) {
  // Break after a comma and before "or" or "and", never anywhere else in a short piece.
  const clauses = text.split(', ');
  const pieces = clauses
    .map((clause, i) => (i < clauses.length - 1 ? `${clause},` : clause))
    .flatMap((clause) => clause.split(/ (?=(?:or|and) )/));
  return (
    <span className="code">
      {pieces.map((piece, i) => (
        <span key={i}>
          <span className={piece.length <= 24 ? 'co-whole' : undefined}>{piece}</span>
          {i < pieces.length - 1 ? ' ' : ''}
        </span>
      ))}
    </span>
  );
}

function Meets({ offering }: { offering: Offering }) {
  return (
    <span className="co-meets">
      {meetParts(offering).map(({ lessonType, text }) => (
        <span key={lessonType} className="co-meet">
          <span className="co-meet-type">{lessonType}</span> <Times text={text} />
        </span>
      ))}
    </span>
  );
}

function Timetable({ offering }: { offering: Offering }) {
  return (
    <dl className="co-timetable">
      {timetable(offering).map(({ lessonType, classes }) => (
        <div key={lessonType}>
          <dt>{lessonType}</dt>
          <dd>
            <ul>
              {classes.map((c) => (
                <li key={c.classNos.join(',')}>
                  <span className="co-class">
                    {c.classNos.length === 1 ? 'Class' : 'Classes'} {c.classNos.join(', ')}
                  </span>{' '}
                  <Times text={c.times.join(' and ')} />
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function examClashText(e: ExamClash, code: string): string {
  const mine = e.a === code ? e.aStart : e.bStart;
  const other = e.a === code ? e.b : e.a;
  const theirs = e.a === code ? e.bStart : e.aStart;
  const assumed = e.assumedDuration
    ? ' NUSMods lists no length for at least one of them, so two hours were assumed.'
    : '';
  return `The exam (${examStart(mine)}) overlaps the ${other} exam (${examStart(theirs)}).${assumed}`;
}

/** The reasons a fit line could be less than exact, one sentence each. */
function fitNotes(fit: Fit): string[] {
  const notes: string[] = [];
  if (fit.approximate) {
    notes.push(
      'A lesson has no list of week numbers on NUSMods, so every week was assumed. A clash shown may not be real.',
    );
  }
  if (!fit.complete) notes.push('The check stopped at its safety limit, so this is a best effort.');
  return notes;
}

function fitText(fit: Fit): string | null {
  const twins = fit.sameClass.map((other) => sameClassText(other)).join('. ');
  // The line above already says there is no Semester 2 class; repeating it adds nothing.
  if (fit.kind === 'not-offered') return twins || null;
  if (fit.kind === 'no-timetable') {
    return ['Cannot be checked: no timetable on NUSMods', twins].filter(Boolean).join('. ');
  }
  return fit.text;
}

const CardBody = forwardRef<HTMLHeadingElement, Props>(function CourseCard(
  { row, semester, fit, inPlan, taken, planFull, known, aliasesOf, onToggle, onToggleTaken, featured = false },
  headingRef,
) {
  const { course, offering, topics } = row;
  const { code } = course;
  const [open, setOpen] = useState(featured);
  const headId = useId();
  const detailsId = useId();
  const fullId = useId();

  const other = course.offerings.find((o) => o.semester !== semester && o.lessons.length > 0);
  const fitLine = fit ? fitText(fit) : null;
  const notes = fit ? fitNotes(fit) : [];
  // A course in the plan that overlaps something else in it says so, in words as well as in red.
  const ownClash = fit ? ownClashNote(fit, code) : '';
  const hours = workloadRows(course.workload);
  const requirements = [
    { label: 'Prerequisite', text: course.prerequisite },
    { label: 'Corequisite', text: course.corequisite },
    { label: 'Preclusion', text: course.preclusion },
  ].filter((r): r is { label: string; text: string } => Boolean(r.text));
  const canAdd = offering !== undefined || inPlan;
  const blocked = !inPlan && planFull;

  return (
    <article
      className={`co-card${inPlan ? ' co-in-plan' : ''}${offering ? '' : ' co-no-class'}`}
      aria-labelledby={headId}
    >
      <div className="co-summary">
        <div className="co-identity">
          <h3 id={headId} className="co-title" tabIndex={featured ? -1 : undefined} ref={headingRef}>
            <span className={`code co-code${inPlan ? ' marked' : ''}`}>{code}</span> <span>{course.title}</span>
          </h3>
          <div className="co-labels">
            <GroupBadge course={course} />
            {taken ? <TakenBadge /> : null}
            {topics.map((t) => (
              <span key={t} className="tag co-topic">
                {TOPICS[t]}
              </span>
            ))}
          </div>
        </div>

        <dl className="co-facts">
          <div>
            <dt>Meets</dt>
            <dd>
              {!offering ? (
                `NUSMods lists no Semester ${semester} class`
              ) : offering.lessons.length === 0 ? (
                'No timetable on NUSMods'
              ) : (
                <Meets offering={offering} />
              )}
            </dd>
          </div>
          {!offering && other ? (
            <div>
              <dt>Semester {other.semester}</dt>
              <dd>
                <Meets offering={other} />
              </dd>
            </div>
          ) : null}
          {offering ? (
            <div>
              <dt>Exam</dt>
              <dd>
                {offering.examDate ? (
                  <Times text={examWindow(offering.examDate, offering.examDuration)} />
                ) : (
                  'No exam listed on NUSMods'
                )}
                {examFactIds([code]).map((id) => (
                  <Sourced key={id} id={id} />
                ))}
              </dd>
            </div>
          ) : null}
          {fit && fitLine ? (
            <div>
              <dt>Your plan</dt>
              <dd className={`co-fit co-fit-${fit.kind}`}>
                {fitLine}
                {ownClash || notes.length > 0 ? '.' : ''}
                {ownClash ? <span className="co-fit-own"> {ownClash}</span> : null}
                {notes.map((note) => (
                  <span key={note} className="co-fit-note">
                    {' '}
                    {note}
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Reviews</dt>
            {/* The one link from a card to NUSMods. The reviews are there; this site does not read them. */}
            <dd>
              <ExternalLink href={nusmodsCourseUrl(code)}>
                On NUSMods<span className="visually-hidden"> (reviews of {code})</span>
              </ExternalLink>
              . This site does not read or summarise them.
            </dd>
          </div>
        </dl>

        <div className="co-actions">
          {canAdd ? (
            <button
              type="button"
              className="button co-toggle"
              disabled={blocked}
              aria-describedby={blocked ? fullId : undefined}
              onClick={() => onToggle(code)}
            >
              {inPlan ? 'Remove from plan' : 'Add to plan'}
              <span className="visually-hidden"> {code}</span>
            </button>
          ) : null}
          <button type="button" className="button co-taken" onClick={() => onToggleTaken(code)}>
            {taken ? 'Unmark as taken' : 'Mark as taken'}
            <span className="visually-hidden"> {code}</span>
          </button>
          <button
            type="button"
            className="button co-more"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((o) => !o)}
          >
            Details<span className="visually-hidden"> {code}</span>
          </button>
          {canAdd && blocked ? (
            <p id={fullId} className="small muted co-full">
              Your plan holds {PLAN_COURSE_LIMIT} courses, the most this site keeps. Remove one to add another.
            </p>
          ) : null}
        </div>
      </div>

      <div id={detailsId} className="co-details-wrap" hidden={!open}>
        {open ? (
          <div className="co-details">
            <div className="co-col">
              {fit && (fit.conflicts.length > 0 || fit.examClashes.length > 0) ? (
                <section className="co-section">
                  <h4 className="co-h">{inPlan ? 'Clashes inside your plan' : 'Against your plan'}</h4>
                  {inPlan && fit.conflicts.length > 0 ? (
                    <p className="small muted">
                      What still overlaps in the choice of classes with the fewest overlaps.
                    </p>
                  ) : null}
                  <ul className="co-clashes">
                    {fit.conflicts.map((c) => {
                      const text = describeConflict(c, aliasesOf);
                      return <li key={text}>{text}.</li>;
                    })}
                    {fit.examClashes.map((e) => (
                      <li key={`${e.a}-${e.b}`}>{examClashText(e, code)}</li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className="co-section">
                <h4 className="co-h">
                  {offering ? `Semester ${semester} timetable, as listed on NUSMods` : 'Timetable'}
                </h4>
                {!offering ? (
                  <p>NUSMods lists no Semester {semester} class.</p>
                ) : offering.lessons.length === 0 ? (
                  <p>No timetable on NUSMods.</p>
                ) : (
                  <Timetable offering={offering} />
                )}
                {!offering && other ? (
                  <>
                    <p className="co-lead">Semester {other.semester} timetable, as listed on NUSMods</p>
                    <Timetable offering={other} />
                  </>
                ) : null}
              </section>

              {hours ? (
                <section className="co-section">
                  <h4 className="co-h">Hours per week, as listed on NUSMods</h4>
                  <dl className="co-hours">
                    {hours.map(({ label, hours: h }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{h}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}
            </div>

            <div className="co-col">
              <section className="co-section">
                <h4 className="co-h">Description on NUSMods</h4>
                <p>{course.description || 'NUSMods gives no description.'}</p>
              </section>

              <section className="co-section">
                <h4 className="co-h">Requirements</h4>
                {requirements.length > 0 ? (
                  <>
                    <dl className="co-kv">
                      {requirements.map(({ label, text }) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{text}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="small muted">As written on NUSMods; this site does not check them.</p>
                  </>
                ) : (
                  <p>NUSMods lists no prerequisite, corequisite or preclusion for {code}.</p>
                )}
              </section>

              {course.aliases.length > 0 || (course.gradingBasis && course.gradingBasis !== 'Graded') ? (
                <section className="co-section">
                  <h4 className="co-h">Also on NUSMods</h4>
                  {course.aliases.length > 0 ? (
                    <p>
                      Other {course.aliases.length === 1 ? 'code' : 'codes'} NUSMods lists for this course:{' '}
                      {course.aliases.map((alias, i) => (
                        <span key={alias}>
                          {i > 0 ? ', ' : ''}
                          {known(alias) ? (
                            <a className="code" href={buildHash('courses', alias)}>
                              {alias}
                            </a>
                          ) : (
                            <span className="code">{alias}</span>
                          )}
                        </span>
                      ))}
                      .
                    </p>
                  ) : null}
                  {course.gradingBasis && course.gradingBasis !== 'Graded' ? (
                    <p>Grading basis: {course.gradingBasis}.</p>
                  ) : null}
                </section>
              ) : null}

              <CourseNotes code={code} />
            </div>

            <p className="co-links">
              {featured ? null : (
                <a className="small" href={buildHash('courses', code)}>
                  Link to this card
                </a>
              )}
              <ReportLink where={`the ${code} card`} />
            </p>
          </div>
        ) : null}
      </div>
    </article>
  );
});

/** One course in the catalogue: a compact summary, with the rest behind "Details". */
export const CourseCard = memo(CardBody);
