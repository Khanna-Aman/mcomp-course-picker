import { useEffect, useMemo, useRef, useState } from 'react';
import { GroupBadge } from '../../components/GroupBadge';
import { ReportLink } from '../../components/ReportLink';
import { TakenBadge } from '../../components/TakenBadge';
import { TOPICS } from '../../lib/cards';
import type { Card, Topic } from '../../lib/cards';
import type { Fit } from '../../lib/fit';
import type { Ranked } from '../../lib/quiz';
import { buildHash } from '../../lib/route';
import type { Course } from '../../lib/types';
import { groupReasons, pointsText } from './reasons';

/** Rows shown before the reader asks for the whole list. */
const TOP_ROWS = 15;

interface RowProps {
  /** Shared by every course with the same points. */
  position: number;
  /** True when a course next to this one has the same points. */
  tied: boolean;
  entry: Ranked;
  course: Course;
  /** Null when the plan is empty and there is nothing to compare with. */
  fit: Fit | null;
  /** True when this row must carry its own sentence about assumed weeks (the plan alone does not already need one). */
  noteApproximate: boolean;
  /** True when this row must carry its own sentence about a search that stopped early. */
  noteIncomplete: boolean;
  inPlan: boolean;
  /** True when the student marked the course as taken (shown only when they asked to see those). */
  taken: boolean;
  /** The course's topic tags, main topic first. */
  topics: readonly Topic[];
  /** True when the plan holds as many courses as it can, so nothing more can be added. */
  planFull: boolean;
  onToggle: (code: string) => void;
}

function fitClass(fit: Fit): string {
  if (fit.kind === 'clash' || fit.kind === 'exam-clash') return 'qz-fit qz-fit-clash';
  if (fit.kind === 'fits') return 'qz-fit qz-fit-ok';
  if (fit.kind === 'in-plan') return 'qz-fit marked';
  return 'qz-fit';
}

function Row({
  position,
  tied,
  entry,
  course,
  fit,
  noteApproximate,
  noteIncomplete,
  inPlan,
  taken,
  topics,
  planFull,
  onToggle,
}: RowProps) {
  const groups = groupReasons(entry.reasons);
  const claim = [
    `${course.code} has ${pointsText(entry.points)}`,
    ...groups.matched.map((r) => `matched: ${r.text} (+${r.points})`),
    ...groups.missed.map((t) => `missed: ${t}`),
    ...groups.unknown.map((t) => `no data: ${t}`),
  ].join('; ');

  return (
    <li className="qz-row" tabIndex={-1}>
      <span className="qz-pos">
        <span className="visually-hidden">Position </span>
        {position}
        {tied ? <span className="visually-hidden">, tied</span> : null}
      </span>
      <div className="qz-body">
        <div className="qz-head">
          <h4 className="qz-name">
            <span className={inPlan ? 'code marked' : 'code'}>{course.code}</span> {course.title}
          </h4>
          <p className="qz-points">
            <span className="qz-points-n">{entry.points}</span> {entry.points === 1 ? 'point' : 'points'}
          </p>
        </div>
        <p className="qz-badge qz-topics-line">
          <GroupBadge course={course} />
          {taken ? <TakenBadge /> : null}
          {topics.map((t, i) => (
            <span key={t} className={i === 0 ? 'tag qz-topic qz-topic-main' : 'tag qz-topic'}>
              {i === 0 ? `Main topic: ${TOPICS[t]}` : TOPICS[t]}
            </span>
          ))}
        </p>

        <dl className="qz-why">
          {groups.matched.length > 0 && (
            <div className="qz-why-matched">
              <dt>Matched</dt>
              <dd>
                <ul role="list">
                  {groups.matched.map((r, i) => (
                    <li key={`${i}-${r.text}`}>
                      <span className="qz-plus code">+{r.points}</span> <span>{r.text}</span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {groups.missed.length > 0 && (
            <div>
              <dt>Missed</dt>
              <dd>
                <ul role="list">
                  {groups.missed.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {groups.unknown.length > 0 && (
            <div>
              <dt>No data</dt>
              <dd>
                <ul role="list">
                  {groups.unknown.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {fit && (
            <div>
              <dt>Your plan</dt>
              <dd>
                <span className={fitClass(fit)}>{fit.text}</span>
                {noteApproximate && (
                  <>
                    {' '}
                    <span className="qz-fit-note">
                      A lesson has no week list on NUSMods, so every week was assumed: this may overstate a clash.
                    </span>
                  </>
                )}
                {noteIncomplete && (
                  <>
                    {' '}
                    <span className="qz-fit-note">
                      The clash search stopped at its safety limit, so this is a best effort.
                    </span>
                  </>
                )}
              </dd>
            </div>
          )}
        </dl>

        <div className="qz-actions no-print">
          <button
            type="button"
            className="button qz-toggle"
            disabled={!inPlan && planFull}
            onClick={() => onToggle(course.code)}
          >
            {inPlan ? 'Remove from plan' : 'Add to plan'}
            <span className="visually-hidden">: {course.code}</span>
          </button>
          <a className="qz-card-link" href={buildHash('courses', course.code)}>
            Course card<span className="visually-hidden"> for {course.code}</span>
          </a>
          <span className="qz-report">
            <ReportLink where={`the Find by topic row for ${course.code}`} claim={claim} />
          </span>
        </div>
      </div>
    </li>
  );
}

interface Props {
  ranked: readonly Ranked[];
  courses: ReadonlyMap<string, Course>;
  /** Fit of every listed course beside the plan, or null when the plan is empty. */
  fits: ReadonlyMap<string, Fit> | null;
  /** True when the plan alone already has a lesson with assumed weeks: the page says so once, above the list. */
  planApproximate: boolean;
  /** False when the clash search already stopped early on the plan alone: also said once, above the list. */
  planComplete: boolean;
  planFull: boolean;
  has: (code: string) => boolean;
  isTaken: (code: string) => boolean;
  /** The topic tags of each course, by code. */
  cards: ReadonlyMap<string, Card>;
  onToggle: (code: string) => void;
}

export function ResultList({
  ranked,
  courses,
  fits,
  planApproximate,
  planComplete,
  planFull,
  has,
  isTaken,
  cards,
  onToggle,
}: Props) {
  const [showAll, setShowAll] = useState(false);
  /** After "Show all", focus moves to the first row that was hidden, so a keyboard reader carries on from there. */
  const [focusRow, setFocusRow] = useState<number | null>(null);
  /** Set when the reader folds the list back, so the button they pressed can be brought back into view. */
  const [folded, setFolded] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const more = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusRow === null) return;
    const row = list.current?.children[focusRow];
    if (row instanceof HTMLElement) row.focus();
    setFocusRow(null);
  }, [focusRow]);

  // Folding 88 rows back to 15 shortens the page under the reader. Keep the button they pressed on screen.
  useEffect(() => {
    if (!folded) return;
    const el = more.current;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    setFolded(false);
  }, [folded]);

  const total = ranked.length;
  const shown = showAll ? ranked : ranked.slice(0, TOP_ROWS);
  // Courses with the same points share a position (1, 1, 1, 4), so the order inside a tie does not read as a rank.
  const positions = useMemo(() => {
    const out: number[] = [];
    ranked.forEach((entry, i) => {
      const before = i > 0 ? ranked[i - 1] : undefined;
      out.push(before !== undefined && before.points === entry.points ? (out[i - 1] ?? i + 1) : i + 1);
    });
    return out;
  }, [ranked]);
  const tied = (i: number) => {
    const points = ranked[i]?.points;
    return ranked[i - 1]?.points === points || ranked[i + 1]?.points === points;
  };

  return (
    <>
      <ol className="qz-list" role="list" ref={list}>
        {shown.map((entry, i) => {
          const course = courses.get(entry.code);
          if (!course) return null;
          const fit = fits?.get(entry.code) ?? null;
          return (
            <Row
              key={entry.code}
              position={positions[i] ?? i + 1}
              tied={tied(i)}
              entry={entry}
              course={course}
              fit={fit}
              noteApproximate={fit !== null && fit.approximate && !planApproximate}
              noteIncomplete={fit !== null && !fit.complete && planComplete}
              inPlan={has(entry.code)}
              taken={isTaken(entry.code)}
              topics={(cards.get(entry.code)?.topics ?? []).filter((t) =>
                Object.prototype.hasOwnProperty.call(TOPICS, t),
              )}
              planFull={planFull}
              onToggle={onToggle}
            />
          );
        })}
      </ol>
      {total > TOP_ROWS && (
        <div className="qz-more no-print" ref={more}>
          <span className="muted small">
            Showing {shown.length} of {total}.
          </span>
          {showAll ? (
            <button
              type="button"
              className="button"
              onClick={() => {
                setShowAll(false);
                setFolded(true);
              }}
            >
              Show the first {TOP_ROWS} only
            </button>
          ) : (
            <button
              type="button"
              className="button"
              onClick={() => {
                setShowAll(true);
                setFocusRow(TOP_ROWS);
              }}
            >
              Show all {total}
            </button>
          )}
        </div>
      )}
    </>
  );
}
