import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { check, offeringFor } from '../lib/clash';
import type { Selection } from '../lib/clash';
import { fitOf } from '../lib/fit';
import type { Fit } from '../lib/fit';
import { planIsEmpty } from '../lib/plan';
import { answered, maxPoints, NO_ANSWERS, rank } from '../lib/quiz';
import type { Answers } from '../lib/quiz';
import { buildHash } from '../lib/route';
import { useStore } from '../state/store';
import '../styles/quiz.css';
import { isUntouched, loadAnswers, saveAnswers } from './quiz/answers';
import { PointsTable } from './quiz/PointsTable';
import { QuizForm } from './quiz/QuizForm';
import { offeredTopics, PLAN_COURSE_LIMIT, planNotes, pointsText } from './quiz/reasons';
import { ResultList } from './quiz/ResultList';

/** Brings a heading into view and moves focus to it. The site uses hash routes, so "#id" links are not available. */
function goTo(el: HTMLElement | null): void {
  if (!el) return;
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
  el.focus({ preventScroll: true });
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The preference quiz. Answers go through rank() in src/lib/quiz.ts and the
 * page shows what came back: points, and every reason behind them.
 */
export function Quiz() {
  const { catalogue, semester, courses, cards, plan, planCourses, unknownCodes, has, toggleCourse, planSaved } =
    useStore();

  const offered = useMemo(
    () => [...courses.values()].filter((c) => offeringFor(c, semester) !== undefined),
    [courses, semester],
  );
  const topics = useMemo(() => offeredTopics(cards.values(), new Set(offered.map((c) => c.code))), [cards, offered]);

  const [answers, setAnswers] = useState<Answers>(() => loadAnswers(topics));
  // False when the browser refuses to keep the answers; the form then says how long they last.
  const [kept, setKept] = useState(true);
  useEffect(() => {
    setKept(saveAnswers(answers));
  }, [answers]);

  const isAnswered = answered(answers);
  const ranked = useMemo(
    () => (isAnswered ? rank(offered, cards, answers, semester) : []),
    [isAnswered, offered, cards, answers, semester],
  );
  const most = maxPoints(answers);
  const leftOut = answers.level5000Only ? offered.filter((c) => c.level === 4000).length : 0;

  // The fit of every offered course beside the plan: about ninety clash checks, redone only when the plan changes.
  const planEmpty = planIsEmpty(plan);
  const planFit = useMemo(() => {
    if (planEmpty) return null;
    const base: Selection = {
      semester,
      courses: planCourses,
      blocks: plan.blocks,
      skip: plan.skip,
      pinned: plan.pinned,
    };
    const result = check(base);
    const fits = new Map<string, Fit>();
    for (const c of offered) fits.set(c.code, fitOf(base, result, c));
    return {
      fits,
      notes: planNotes(result, unknownCodes, semester),
      approximate: result.approximate,
      complete: result.searchComplete,
    };
  }, [planEmpty, semester, planCourses, plan, offered, unknownCodes]);

  // The announcement is written after the plan has changed, from the plan itself,
  // so it cannot disagree with the button however fast the clicks come.
  const [said, setSaid] = useState('');
  const toggledCode = useRef<string | null>(null);
  const onToggle = useCallback(
    (code: string) => {
      if (toggleCourse(code)) toggledCode.current = code;
      // The button is disabled on a full plan; this only catches a click that came before it was.
      else setSaid(`${code} not added: your plan holds ${PLAN_COURSE_LIMIT} courses, the most this site keeps.`);
    },
    [toggleCourse],
  );
  useEffect(() => {
    const code = toggledCode.current;
    if (code === null) return;
    toggledCode.current = null;
    setSaid(`${code} ${plan.courses.includes(code) ? 'added to' : 'removed from'} your plan.`);
  }, [plan.courses]);

  const listTitle = useRef<HTMLHeadingElement>(null);
  const howTitle = useRef<HTMLHeadingElement>(null);
  const toHow = (e: MouseEvent) => {
    e.preventDefault();
    goTo(howTitle.current);
  };

  const first = ranked[0];
  const planFull = plan.courses.length >= PLAN_COURSE_LIMIT;
  const planSize = [
    plan.courses.length > 0 ? count(plan.courses.length, 'course', 'courses') : '',
    plan.blocks.length > 0 ? count(plan.blocks.length, 'busy block', 'busy blocks') : '',
  ]
    .filter(Boolean)
    .join(' and ');

  return (
    <div className="qz-page">
      <header className="qz-intro">
        <h2>Preference quiz</h2>
        <p>
          This is a points count from your answers, not advice. Every course on the list shows which answers it matched,
          which it missed and which this site has no data for.{' '}
          <a href={buildHash('quiz')} onClick={toHow}>
            How the points work
          </a>
        </p>
      </header>

      <div className="qz-layout">
        <QuizForm
          answers={answers}
          topics={topics}
          kept={kept || isUntouched(answers)}
          onChange={setAnswers}
          onClear={() => setAnswers(NO_ANSWERS)}
          onShowList={() => goTo(listTitle.current)}
        />

        <section className="qz-result" aria-labelledby="qz-result-title">
          <h3 id="qz-result-title" ref={listTitle} tabIndex={-1}>
            Your list
          </h3>

          <div className="qz-summary" aria-live="polite">
            {!isAnswered ? (
              <p className="status">
                Answer at least one question and your list appears here.
                {answers.level5000Only ? ' The level-4000 filter alone does not rank anything.' : ''}
              </p>
            ) : !first ? (
              <p className="status warn">
                {leftOut > 0
                  ? 'No course is left on the list. Untick the level-4000 filter.'
                  : `NUSMods lists no Semester ${semester} class for any course in this site's snapshot, so there is nothing to rank.`}
              </p>
            ) : (
              <>
                <p>
                  {leftOut > 0
                    ? `${ranked.length} of the ${count(offered.length, 'course', 'courses')}`
                    : count(ranked.length, 'course', 'courses')}{' '}
                  that NUSMods lists for Semester {semester}, best match first. Most points possible with your answers:{' '}
                  {most}.
                  {leftOut > 0 ? ` ${count(leftOut, 'level-4000 course is', 'level-4000 courses are')} left out.` : ''}
                </p>
                {first.points > 0 ? (
                  <p className="visually-hidden">
                    First on the list: {first.code} with {pointsText(first.points)}.
                  </p>
                ) : (
                  <p className="status warn">
                    No course scores a point with your answers. Loosen one: tick more topics, untick a day, or set a
                    question back to no preference.
                  </p>
                )}
              </>
            )}
          </div>
          <p className="visually-hidden" aria-live="polite">
            {said}
          </p>

          {isAnswered && first && (
            <>
              <div className="qz-key small muted">
                <p>
                  Courses with the same points are tied, and ties are listed in course-code order. Matched answers add
                  the points shown. Missed answers add none. No data means this site cannot judge that answer from its
                  data, so it adds none either.
                </p>
                {planFit ? (
                  <p>
                    The &quot;Your plan&quot; line checks each course against the {planSize} in{' '}
                    <a href={buildHash('planner')}>your plan</a>.
                  </p>
                ) : (
                  <p>Your plan is empty. Add a course and each row also says whether the others fit beside it.</p>
                )}
                {planFull && (
                  <p>
                    Your plan holds {PLAN_COURSE_LIMIT} courses, the most this site keeps. Remove one to add another.
                  </p>
                )}
                {!planSaved && (
                  <p className="status warn">
                    This browser is not letting the site save your plan, so it lasts until you close or reload this
                    page.
                  </p>
                )}
              </div>
              {planFit && planFit.notes.length > 0 && (
                <ul className="qz-plan-notes status warn small" role="list">
                  {planFit.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
              <ResultList
                ranked={ranked}
                courses={courses}
                fits={planFit?.fits ?? null}
                planApproximate={planFit?.approximate ?? false}
                planComplete={planFit?.complete ?? true}
                planFull={planFull}
                has={has}
                onToggle={onToggle}
              />
            </>
          )}
        </section>
      </div>

      <PointsTable ref={howTitle} semester={semester} timetableFetched={catalogue.generatedAt} />
    </div>
  );
}
