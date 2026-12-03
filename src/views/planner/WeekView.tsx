import { Fragment, useMemo } from 'react';
import type { RefObject } from 'react';
import { ReportLink } from '../../components/ReportLink';
import { CALENDAR_FACTS, dateOf, holidayOn, longDate, recessFollows, shortDate, weekLabel } from '../../lib/calendar';
import type { Holiday } from '../../lib/calendar';
import type { Conflict } from '../../lib/clash';
import { describeLesson } from '../../lib/format';
import { buildHash } from '../../lib/route';
import { DAYS, TEACHING_WEEKS } from '../../lib/types';
import type { Day } from '../../lib/types';
import { useStore } from '../../state/store';
import { describeBlock } from './blocks';
import { classWord } from './classes';
import type { ChosenClass } from './classes';
import { GROUP_LABEL, GROUP_ORDER } from './fitRows';
import {
  axisBounds,
  clashWeeks,
  columnSpan,
  dayColumns,
  hhmm,
  holidayTag,
  itemsInWeek,
  placeDay,
  rowBoundaries,
  rowsOf,
  visibleDays,
} from './weekLayout';
import type { TimetableItem, WeekItem } from './weekLayout';

/** Height of one hour in the grid. Rows grow past it when a lesson needs more room for its text. */
const HOUR_REM = 3.25;

interface Props {
  /** Every lesson of the chosen classes and every block, for the whole semester. */
  items: readonly TimetableItem[];
  conflicts: readonly Conflict[];
  chosen: readonly ChosenClass[];
  /** Lesson types left out of the check, as "CS5242 Tutorial". */
  skipped: readonly string[];
  noTimetable: readonly string[];
  notOffered: readonly string[];
  week: number;
  onWeek: (week: number) => void;
  headingRef: RefObject<HTMLHeadingElement>;
}

interface DayInfo {
  day: Day;
  /** ISO date of this day in the chosen week. */
  date: string | null;
  holiday: Holiday | null;
  items: WeekItem[];
}

function what(item: WeekItem, long: boolean): string {
  if (item.kind === 'block') return 'Your block';
  if (item.classNos.length !== 1) return `${item.lessonType}, any of ${item.classNos.length} classes`;
  return long ? `${item.lessonType} class ${item.classNos[0]}` : `${item.lessonType} ${item.classNos[0]}`;
}

function Title({ item, marked }: { item: WeekItem; marked: boolean }) {
  if (item.kind === 'block') return <strong className="pl-ev-title">{item.title}</strong>;
  return <span className={marked ? 'pl-ev-title code marked' : 'pl-ev-title code'}>{item.title}</span>;
}

interface GridProps {
  dayInfo: readonly DayInfo[];
  columns: readonly number[];
  axis: { start: number; end: number };
  weekItems: readonly WeekItem[];
}

function Grid({ dayInfo, columns, axis, weekItems }: GridProps) {
  const boundaries = rowBoundaries(axis, weekItems);
  const tracks = boundaries.slice(1).map((t, i) => t - boundaries[i]);
  const template = {
    gridTemplateColumns: `2.75rem ${columns.map((n) => `repeat(${n}, minmax(0, 1fr))`).join(' ')}`,
    gridTemplateRows: `auto ${tracks.map((m) => `minmax(${((m / 60) * HOUR_REM).toFixed(3)}rem, auto)`).join(' ')}`,
  };
  const firstColumn: number[] = [];
  let next = 2;
  for (const n of columns) {
    firstColumn.push(next);
    next += n;
  }
  const hours: number[] = [];
  for (let t = axis.start; t < axis.end; t += 60) hours.push(t);

  return (
    <div className="pl-grid" style={template}>
      {dayInfo.map((info, d) => (
        <div
          key={info.day}
          id={`pl-day-${info.day}`}
          className={info.holiday ? 'pl-dayhead pl-holiday' : 'pl-dayhead'}
          style={{ gridRow: 1, gridColumn: `${firstColumn[d]} / span ${columns[d]}` }}
        >
          <span className="pl-dayname">
            {info.day.slice(0, 3)}
            <span className="visually-hidden">{info.day.slice(3)}</span>
          </span>
          {info.date && <span className="pl-daydate">{shortDate(info.date)}</span>}
          {info.holiday && <span className="pl-dayholiday">{info.holiday.name}</span>}
        </div>
      ))}
      {dayInfo.map((info, d) => (
        <ul
          key={info.day}
          className={info.holiday ? 'pl-day pl-holiday' : 'pl-day'}
          aria-labelledby={`pl-day-${info.day}`}
          style={{ gridRow: '2 / -1', gridColumn: `${firstColumn[d]} / span ${columns[d]}` }}
        >
          {placeDay(info.items).map(({ item, column, columns: needed }) => {
            const rows = rowsOf(boundaries, item);
            const across = columnSpan(column, needed, columns[d]);
            return (
              <li
                key={item.id}
                className={`pl-ev pl-ev-${item.group}${item.clash ? ' pl-ev-clash' : ''}`}
                style={{
                  gridRow: `${rows.from + 1} / ${rows.to + 1}`,
                  gridColumn: `${across.offset + 1} / span ${across.span}`,
                }}
              >
                <Title item={item} marked={false} />
                {item.clash && <strong className="pl-ev-flag">Clash</strong>}
                <span className="pl-ev-what">{what(item, false)}</span>
                <span className="pl-ev-time code">
                  {hhmm(item.start)} to {hhmm(item.end)}
                </span>
                {info.holiday && (
                  // The date's name, cut at its first comma, or its short tag. Not every marked date is a
                  // holiday (the day before Chinese New Year is not), so the block never calls it one.
                  <span className="pl-ev-holiday">
                    <span className="visually-hidden">Falls on </span>
                    {info.holiday.tag ?? holidayTag(info.holiday.name)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ))}
      {hours.map((t) => {
        const row = boundaries.indexOf(t) + 2;
        return (
          <Fragment key={t}>
            <span className="pl-hour code" aria-hidden="true" style={{ gridRow: row, gridColumn: 1 }}>
              {hhmm(t)}
            </span>
            <span className="pl-hourline" aria-hidden="true" style={{ gridRow: row, gridColumn: '2 / -1' }} />
          </Fragment>
        );
      })}
    </div>
  );
}

function Agenda({ dayInfo }: { dayInfo: readonly DayInfo[] }) {
  const shown = dayInfo.filter((info) => info.items.length > 0 || info.holiday);
  return (
    <div className="pl-agenda">
      {shown.map((info) => (
        <section key={info.day} className="pl-agenda-day" aria-labelledby={`pl-agenda-${info.day}`}>
          <h4 id={`pl-agenda-${info.day}`}>
            {info.day} {info.date && <span className="pl-daydate">{shortDate(info.date)}</span>}
          </h4>
          {info.holiday && (
            <p className="small pl-agenda-holiday">
              <strong>{info.holiday.name}.</strong> {info.holiday.effect}
            </p>
          )}
          {info.items.length === 0 ? (
            <p className="small muted">Nothing in your plan on this day.</p>
          ) : (
            <ul className="pl-agenda-list">
              {info.items.map((item) => (
                <li key={item.id} className={`pl-ag pl-ev-${item.group}${item.clash ? ' pl-ev-clash' : ''}`}>
                  <span className="pl-ag-time code">
                    {hhmm(item.start)} to {hhmm(item.end)}
                  </span>
                  <span className="pl-ag-what">
                    <Title item={item} marked /> {what(item, true)}
                  </span>
                  {item.clash && <strong className="pl-ev-flag">Clash</strong>}
                  {info.holiday && <span className="pl-ev-note">Falls on {info.holiday.name}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** Section E: one teaching week as a grid (wide) or an agenda (narrow), then the whole semester in lines. */
export function WeekView({
  items,
  conflicts,
  chosen,
  skipped,
  noTimetable,
  notOffered,
  week,
  onWeek,
  headingRef,
}: Props) {
  const { plan, semester } = useStore();

  const days = useMemo(() => visibleDays(items), [items]);
  const axis = useMemo(() => axisBounds(items), [items]);
  const columns = useMemo(() => dayColumns(items, days), [items, days]);
  const weekItems = useMemo(() => itemsInWeek(items, week, conflicts), [items, week, conflicts]);
  const clashing = useMemo(() => new Set(clashWeeks(conflicts)), [conflicts]);

  const dayInfo: DayInfo[] = days.map((day) => {
    const index = DAYS.indexOf(day);
    return {
      day,
      date: dateOf(week, day),
      holiday: holidayOn(week, day),
      items: weekItems.filter((item) => item.day === index),
    };
  });
  const holidays = dayInfo.filter((info) => info.holiday !== null);
  const groupsShown = GROUP_ORDER.filter((group) => items.some((item) => item.group === group));
  const blocksShown = items.some((item) => item.group === 'busy');
  const nothingListed =
    chosen.length === 0 &&
    plan.blocks.length === 0 &&
    skipped.length === 0 &&
    noTimetable.length === 0 &&
    notOffered.length === 0;

  return (
    <section className="pl-section pl-week" aria-labelledby="pl-week-heading">
      <div className="pl-head">
        <h3 id="pl-week-heading" ref={headingRef} tabIndex={-1}>
          Week view
        </h3>
      </div>

      <div className="pl-weeks no-print" role="group" aria-label="Teaching week">
        {TEACHING_WEEKS.map((w) => (
          <Fragment key={w}>
            <button
              type="button"
              className={`pl-weekbtn${w === week ? ' pl-weekbtn-on' : ''}${clashing.has(w) ? ' pl-weekbtn-clash' : ''}`}
              aria-pressed={w === week}
              onClick={() => onWeek(w)}
            >
              <span>
                <span className="visually-hidden">Week </span>
                {w}
              </span>
              {/* The space keeps the name "Week 3 clash" for a screen reader; the layout ignores it. */}
              {clashing.has(w) && ' '}
              {clashing.has(w) && <span className="pl-weekflag">clash</span>}
            </button>
            {recessFollows(w) && <span className="pl-recess">Recess</span>}
          </Fragment>
        ))}
      </div>

      <p className="pl-weeklabel" aria-live="polite">
        <strong>{weekLabel(week)}</strong>
        {clashing.has(week) ? <span className="pl-text-clash"> Clash in this week.</span> : null}
      </p>

      {axis === null ? (
        <p className="muted">
          {plan.courses.length === 0 && plan.blocks.length === 0
            ? 'Add a course or a block and its week appears here.'
            : skipped.length > 0
              ? 'Nothing to draw: every lesson with a timetable is left out of the check.'
              : 'No class in your plan has a timetable to draw.'}
        </p>
      ) : (
        <>
          {weekItems.length === 0 && <p className="muted">Nothing in your plan meets in this week.</p>}
          <Grid dayInfo={dayInfo} columns={columns} axis={axis} weekItems={weekItems} />
          <Agenda dayInfo={dayInfo} />

          {holidays.length > 0 && (
            <ul className="pl-holidays small">
              {holidays.map((info) => (
                <li key={info.day}>
                  <strong>
                    {info.date ? `${longDate(info.date)}: ` : ''}
                    {info.holiday?.name}.
                  </strong>{' '}
                  {info.holiday?.effect}
                </li>
              ))}
            </ul>
          )}

          <ul className="pl-legend small" aria-label="What the colours mean">
            {groupsShown.map((group) => (
              <li key={group}>
                <span className={`pl-swatch pl-ev-${group}`} aria-hidden="true" />
                {GROUP_LABEL[group]}
              </li>
            ))}
            {blocksShown && (
              <li>
                <span className="pl-swatch pl-ev-busy" aria-hidden="true" />
                Your block
              </li>
            )}
            <li>
              <span className="pl-swatch pl-ev-clash" aria-hidden="true" />
              Clash, also written on the lesson
            </li>
          </ul>
        </>
      )}

      {!nothingListed && (
        <div className="pl-summary">
          <h4>Whole semester</h4>
          <ul className="pl-summary-list">
            {chosen.flatMap((c) =>
              c.lessons.map((lesson, index) => (
                <li key={`${c.key}-${index}`}>
                  <span className="code">{c.code}</span> {c.lessonType} {classWord(c.classNos)}:{' '}
                  <span className="code">{describeLesson(lesson)}</span>
                </li>
              )),
            )}
            {skipped.map((name) => (
              <li key={`skip-${name}`}>{name}: left out of the clash check</li>
            ))}
            {noTimetable.map((code) => (
              <li key={`none-${code}`}>
                <span className="code">{code}</span>: no timetable on NUSMods
              </li>
            ))}
            {notOffered.map((code) => (
              <li key={`off-${code}`}>
                <span className="code">{code}</span>: NUSMods lists no Semester {semester} class
              </li>
            ))}
            {plan.blocks.map((block) => (
              <li key={block.id}>
                <strong>{block.label}</strong> (your block): <span className="code">{describeBlock(block)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="small muted">
        Class times are the ones NUSMods lists. Week dates and holidays are from the NUS academic calendar:{' '}
        <a href={buildHash('rules', CALENDAR_FACTS.holidays)}>sources on the Rules page</a>.{' '}
        <ReportLink where="the planner week view" />
      </p>
    </section>
  );
}
