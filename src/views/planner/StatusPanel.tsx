import type { ReactNode, RefObject } from 'react';
import { ReportLink } from '../../components/ReportLink';
import { Sourced } from '../../components/Sourced';
import { dateOf, holidayOn, longDate } from '../../lib/calendar';
import type { CheckResult } from '../../lib/clash';
import { EXAM_DATE_FACTS, examFactIds } from '../../lib/facts';
import { describeConflict } from '../../lib/fit';
import { examStart } from '../../lib/format';
import { DAYS } from '../../lib/types';
import { useStore } from '../../state/store';
import { joinList } from '../courses/logic';
import { classWord, splitKey } from './classes';
import type { ChosenClass } from './classes';
import type { Verdict } from './verdict';

interface Props {
  result: CheckResult;
  verdict: Verdict;
  /** The class the checker used for each lesson type. */
  chosen: readonly ChosenClass[];
  /** Lesson types the student left out of the check, as "CS5242 Tutorial". */
  skipped: readonly string[];
  /** Pins that took a real choice away from the check, as "CS4248 Lecture class 2". */
  pins: readonly string[];
  onShowWeek: (week: number) => void;
  headingRef: RefObject<HTMLHeadingElement>;
}

const TONE: Record<Verdict['kind'], string> = {
  empty: 'status',
  unchecked: 'status warn',
  unfinished: 'status warn',
  fits: 'status ok',
  clash: 'status clash',
};

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Section D: the answer of the clash check, and everything the check could not cover. */
export function StatusPanel({ result, verdict, chosen, skipped, pins, onShowWeek, headingRef }: Props) {
  const { plan, semester, unknownCodes, update, courses } = useStore();
  const aliasesOf = (code: string) => courses.get(code)?.aliases ?? [];

  const unpin = (key: string) => {
    update((p) => {
      const pinned = { ...p.pinned };
      delete pinned[key];
      return { ...p, pinned };
    });
    // The line with the button goes, so the focus moves to the section heading.
    headingRef.current?.focus();
  };

  const limits: { key: string; body: ReactNode }[] = [];
  if (result.notOffered.length > 0) {
    limits.push({
      key: 'not-offered',
      body: `NUSMods lists no Semester ${semester} class for ${joinList(result.notOffered)}. Not in the check.`,
    });
  }
  if (result.noTimetable.length > 0) {
    limits.push({
      key: 'no-timetable',
      body: `No timetable on NUSMods for ${joinList(result.noTimetable)}. The check cannot cover ${
        result.noTimetable.length === 1 ? 'it' : 'them'
      }.`,
    });
  }
  if (unknownCodes.length > 0) {
    limits.push({
      key: 'unknown',
      body: `Not in the NUSMods snapshot, so not checked: ${unknownCodes.join(', ')}.`,
    });
  }
  if (skipped.length > 0) {
    limits.push({ key: 'skipped', body: `Left out at your request: ${skipped.join(', ')}.` });
  }
  const otherExamDate = plan.courses.filter((code) => EXAM_DATE_FACTS.has(code));
  if (otherExamDate.length > 0) {
    limits.push({
      key: 'exam-date',
      body: `The exam check uses the NUSMods exam date only, for ${joinList(otherExamDate)} too. The statement above shows another source's date.`,
    });
  }
  for (const key of result.unknownPins) {
    const { code, lessonType } = splitKey(key);
    const pin = Object.prototype.hasOwnProperty.call(plan.pinned, key) ? plan.pinned[key] : '';
    limits.push({
      key: `pin-${key}`,
      body: (
        <>
          Your pin on {code} {lessonType}
          {pin ? `, class ${pin},` : ''} was ignored: the NUSMods snapshot has no such class.{' '}
          <button
            type="button"
            className="pl-linkish no-print"
            aria-label={`Remove the pin on ${code} ${lessonType}`}
            onClick={() => unpin(key)}
          >
            Remove this pin
          </button>
        </>
      ),
    });
  }
  if (result.approximate) {
    limits.push({
      key: 'approximate',
      body: 'NUSMods gives no week list for at least one lesson, so the check assumed it meets every week. That can report a clash that does not happen. It cannot hide one.',
    });
  }
  if (!result.searchComplete) {
    limits.push({
      key: 'incomplete',
      body: 'The search stopped at its safety limit before it had tried every combination of classes, so a better choice may exist. Pin a class or remove a course to narrow it down.',
    });
  }

  return (
    <section className="pl-section" aria-labelledby="pl-status-heading">
      <div className="pl-head">
        <h3 id="pl-status-heading" ref={headingRef} tabIndex={-1}>
          Clash check
        </h3>
      </div>

      <div className="stack" aria-live="polite">
        <div className={TONE[verdict.kind]}>
          <p className="pl-verdict">{verdict.heading}</p>

          {verdict.kind === 'empty' && (
            <p className="small">
              Add a course under "Your courses" and the check runs at once.
              {plan.blocks.length > 0
                ? ` Your ${plural(plan.blocks.length, 'block', 'blocks')} will be checked against every course you add.`
                : ''}
            </p>
          )}

          {verdict.kind === 'unchecked' && (
            <p className="small">No course in your plan has a class the check can use. The reasons are below.</p>
          )}

          {verdict.kind === 'unfinished' && (
            <p className="small">The check found no complete choice of classes before it reached its safety limit.</p>
          )}

          {verdict.kind === 'fits' && (
            <p className="small">
              Classes used:{' '}
              {chosen.map((c, index) => (
                <span key={c.key}>
                  {index > 0 ? '; ' : ''}
                  <span className="code">{c.code}</span> {c.lessonType} {classWord(c.classNos)}
                </span>
              ))}
              .
            </p>
          )}

          {verdict.kind === 'clash' && (
            <>
              <ul className="pl-conflicts">
                {result.conflicts.map((conflict, index) => {
                  const week = conflict.weeks[0];
                  const date = week === undefined ? null : dateOf(week, DAYS[conflict.a.day]);
                  const holiday = week === undefined ? null : holidayOn(week, DAYS[conflict.a.day]);
                  return (
                    <li key={index}>
                      <span>{sentence(describeConflict(conflict, aliasesOf))}.</span>{' '}
                      {date && week !== undefined && (
                        <>
                          <span>
                            First on {longDate(date)}, in week {week}
                            {holiday
                              ? holiday.listed
                                ? `, which the calendar lists as ${holiday.name}`
                                : ` (${holiday.name})`
                              : ''}
                            .
                          </span>{' '}
                          <button
                            type="button"
                            className="pl-linkish no-print"
                            aria-label={`Show week ${week} in the week view`}
                            onClick={() => onShowWeek(week)}
                          >
                            Show week {week}
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
              {(result.searchComplete || pins.length > 0) && (
                <p className="small">
                  {result.searchComplete
                    ? `No other choice of classes has fewer overlaps${pins.length > 0 ? ' with your pins in place' : ''}. `
                    : ''}
                  {pins.length > 0
                    ? `Pinned classes were kept as you set them (${pins.join(', ')}): unpin one to let the check try the others.`
                    : ''}
                </p>
              )}
            </>
          )}
        </div>

        {/* Said either way, so a plan with no exam box does not read as one whose exams were not checked. */}
        {result.examClashes.length === 0 && plan.courses.length > 0 && (
          <p className="small">No overlap among the exam times NUSMods lists for this plan.</p>
        )}

        {result.examClashes.length > 0 && (
          <div className="status clash">
            <p className="pl-verdict">{plural(result.examClashes.length, 'exam overlap', 'exam overlaps')}</p>
            <ul className="pl-conflicts">
              {result.examClashes.map((exam) => (
                <li key={`${exam.a}-${exam.b}`}>
                  <span className="code">{exam.a}</span> starts {examStart(exam.aStart)} and{' '}
                  <span className="code">{exam.b}</span> starts {examStart(exam.bStart)}.
                  {exam.assumedDuration
                    ? ' NUSMods lists no length for at least one of them: duration assumed to be two hours.'
                    : ''}
                </li>
              ))}
            </ul>
            <p className="small">Exam dates and times are the ones NUSMods lists, shown in Singapore time.</p>
          </div>
        )}

        {/* An exam date with a row of its own on the Rules page. The check above uses the NUSMods date only. */}
        {examFactIds(plan.courses).map((id) => (
          <Sourced key={id} id={id} />
        ))}

        {limits.length > 0 && (
          <div className="status warn">
            <p className="pl-verdict">Limits of this check</p>
            <ul className="pl-conflicts">
              {limits.map((limit) => (
                <li key={limit.key}>{limit.body}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="small muted">
        The check compares class times week by week, as NUSMods lists them.{' '}
        <ReportLink where="the planner clash check" claim={verdict.heading} />
      </p>
    </section>
  );
}
