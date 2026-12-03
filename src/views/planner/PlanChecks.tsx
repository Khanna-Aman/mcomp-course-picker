import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Sourced } from '../../components/Sourced';
import { useFacts } from '../../hooks/useFacts';
import { offeringFor } from '../../lib/clash';
import { alsoInPlan, planCounts, takenSplit } from '../../lib/plancounts';
import type { PlanCounts } from '../../lib/plancounts';
import { buildHash } from '../../lib/route';
import type { CourseGroup } from '../../lib/types';
import { useStore } from '../../state/store';
import { joinList } from '../courses/logic';
import '../../styles/planchecks.css';

/**
 * The plan's own numbers, each set beside what a public page says about that
 * number. The site counts; it does not rule on whether a plan is allowed. The
 * sourced sentences come from the fact file by id, never from this component.
 *
 * Courses the student marked as taken are counted apart from the plan, then
 * together, and only from what the student marked: the site knows no grade,
 * pass or exemption. The Units-per-semester row counts this plan only.
 */

/** The fact id quoted beside each row. A row whose fact is missing from the fact file shows no quote. */
const QUOTE = {
  load: 'electives-load-min-max',
  units: 'structure-unit-split',
  it50xx: 'structure-six-essentials',
  chooseFour: 'structure-choose-four',
  level4000: 'electives-level-4000-cap',
  readiness: 'capstone-two-options',
  sameClass: 'electives-paired-codes',
  precluded: 'electives-precluded',
  requisites: 'structure-essential-requisites',
  retake: 'pasted-faqs-no-retake-passed',
} as const;

function list(codes: readonly string[]): string {
  return codes.length ? ` (${joinList(codes)})` : '';
}

function courseCount(n: number): string {
  return `${n} ${n === 1 ? 'course' : 'courses'}`;
}

/** "Marked as taken: 1 (IT5100E), 2 Units. This plan: 2 (IT5100A and IT5100B), 4 Units. Together: 3, 6 Units." */
function SplitLine({ label, parts }: { label: string; parts: [string, string[], number | null][] }) {
  return (
    <p className="pc-count">
      <strong>{label}.</strong>{' '}
      {parts.map(([name, codes, units], i) => (
        <span key={name}>
          {i > 0 ? ' ' : ''}
          {name}: {codes.length}
          {name === 'Together' ? '' : list(codes)}
          {units === null ? '' : `, ${units} Units`}.
        </span>
      ))}
    </p>
  );
}

function groupParts(
  counts: { taken: PlanCounts; plan: PlanCounts; together: PlanCounts },
  pick: (c: PlanCounts) => string[],
  units?: (c: PlanCounts) => number,
): [string, string[], number | null][] {
  return [
    ['Marked as taken', pick(counts.taken), units ? units(counts.taken) : null],
    ['This plan', pick(counts.plan), units ? units(counts.plan) : null],
    ['Together', pick(counts.together), units ? units(counts.together) : null],
  ];
}

export function PlanChecks() {
  const { plan, planCourses, semester, taken, takenCourses, unknownTaken } = useStore();
  const facts = useFacts();
  const counts = useMemo(() => planCounts(planCourses), [planCourses]);
  const split = useMemo(() => takenSplit(takenCourses, planCourses), [takenCourses, planCourses]);
  const both = useMemo(() => alsoInPlan(taken, plan.courses), [taken, plan.courses]);
  if (counts.courses === 0) return null;

  const marked = taken.length > 0;
  const readiness = counts.byGroup['industry-readiness'];
  const essentials = counts.byGroup.essential;
  const codesOf = (group: CourseGroup) => (c: PlanCounts) => c.byGroup[group].codes;
  const notOffered = planCourses.filter((c) => offeringFor(c, semester) === undefined).map((c) => c.code);
  const inBoth = alsoInPlan(
    takenCourses.map((c) => c.code),
    planCourses.map((c) => c.code),
  );
  // Pairs NUSMods links, read across the plan and the courses marked as taken. A pair is shown when at least one
  // of its codes is in the plan; with nothing marked these are the plan's own pairs.
  const inPlan = new Set(planCourses.map((c) => c.code));
  const where = (code: string) => (inPlan.has(code) ? 'which is in this plan' : 'which you marked as taken');
  const sameClass = split.together.sameClass.filter(([a, b]) => inPlan.has(a) || inPlan.has(b));
  const preclusions = split.together.preclusionMentions.filter((m) => inPlan.has(m.course) || inPlan.has(m.names));

  let unitsNote: ReactNode = null;
  if (marked) {
    unitsNote = (
      <p className="small muted">
        Units for a course marked as taken are the Units NUSMods lists for that code now.
        {inBoth.length > 0
          ? ` ${joinList(inBoth)} ${inBoth.length === 1 ? 'is' : 'are'} in both, so ${
              inBoth.length === 1 ? 'it is' : 'they are'
            } added once.`
          : ''}
        {unknownTaken.length > 0
          ? ` ${joinList(unknownTaken)}: not in the NUSMods snapshot, so no Units are added.`
          : ''}
      </p>
    );
  }

  return (
    <section className="pc panel stack" aria-labelledby="pc-heading">
      <h3 id="pc-heading">Your plan beside the published rules</h3>
      <p className="small muted">
        {marked
          ? 'The counts are arithmetic on this plan and on the courses you marked as taken. This site does not know your grades, passes or exemptions, and does not decide whether a plan is allowed.'
          : 'The counts are arithmetic on the courses above. This site does not decide whether a plan is allowed. Courses from earlier semesters are in these counts only if you mark them under "Courses you have already taken".'}
      </p>

      <ul className="pc-rows">
        {both.length > 0 && (
          <li className="pc-flag">
            <p className="pc-count">
              You marked <strong>{joinList(both)}</strong> as taken and {both.length === 1 ? 'it is' : 'they are'} also
              in this plan.
            </p>
            <Sourced id={QUOTE.retake} />
          </li>
        )}

        <li>
          <p className="pc-count">
            <strong>
              {marked ? 'This plan: ' : ''}
              {counts.units} Units
            </strong>{' '}
            across {courseCount(counts.courses)}, as NUSMods lists them
            {notOffered.length > 0
              ? `, including ${joinList(notOffered)}, which NUSMods lists with no Semester ${semester} class`
              : ''}
            . This site&apos;s snapshot holds no CP course, so neither CP5105 nor CP5106 is in this count.
            {marked ? ' Only the courses in this plan are in this count.' : ''}
          </p>
          <Sourced id={QUOTE.load} caveat />
        </li>

        {marked && (
          <li>
            <p className="pc-count">
              <strong>Marked as taken: {split.taken.units} Units</strong> ({courseCount(split.taken.courses)}).{' '}
              <strong>This plan: {split.plan.units} Units</strong> ({courseCount(split.plan.courses)}).{' '}
              <strong>Together: {split.together.units} Units</strong> ({courseCount(split.together.courses)}).
            </p>
            {unitsNote}
            <Sourced id={QUOTE.units} />
          </li>
        )}

        <li>
          {marked ? (
            <SplitLine label="Courses with an IT50xx code" parts={groupParts(split, codesOf('essential'))} />
          ) : (
            <p className="pc-count">
              <strong>
                {essentials.codes.length} {essentials.codes.length === 1 ? 'course' : 'courses'} with an IT50xx code
              </strong>
              {list(essentials.codes)} in this plan.
            </p>
          )}
          <Sourced id={QUOTE.it50xx} caveat />
          <Sourced id={QUOTE.chooseFour} />
        </li>

        <li>
          {marked ? (
            <SplitLine label="Level-4000 electives" parts={groupParts(split, (c) => c.level4000Electives)} />
          ) : (
            <p className="pc-count">
              <strong>
                {counts.level4000Electives.length} level-4000{' '}
                {counts.level4000Electives.length === 1 ? 'elective' : 'electives'}
              </strong>
              {list(counts.level4000Electives)} in this plan.
            </p>
          )}
          <Sourced id={QUOTE.level4000} />
        </li>

        <li>
          {marked ? (
            <SplitLine
              label="Industry Readiness courses"
              parts={groupParts(split, codesOf('industry-readiness'), (c) => c.byGroup['industry-readiness'].units)}
            />
          ) : (
            <p className="pc-count">
              <strong>
                {readiness.codes.length} Industry Readiness {readiness.codes.length === 1 ? 'course' : 'courses'}
              </strong>
              {list(readiness.codes)}, {readiness.units} Units.
            </p>
          )}
          <Sourced id={QUOTE.readiness} caveat />
        </li>

        {sameClass.map(([a, b]) => {
          const plannedBoth = inPlan.has(a) && inPlan.has(b);
          const [marking, planned] = inPlan.has(a) ? [b, a] : [a, b];
          return (
            <li key={`${a}-${b}`} className="pc-flag">
              <p className="pc-count">
                {plannedBoth ? (
                  <>
                    <strong>
                      {a} and {b}
                    </strong>{' '}
                    are both in this plan, and NUSMods lists one as another code for the other.
                  </>
                ) : (
                  <>
                    You marked <strong>{marking}</strong> as taken and <strong>{planned}</strong> is in this plan.
                    NUSMods lists one as another code for the other.
                  </>
                )}
              </p>
              <Sourced id={QUOTE.sameClass} />
            </li>
          );
        })}

        {preclusions.map((m) => (
          <li key={`${m.course}-${m.names}`} className="pc-flag">
            <p className="pc-count">
              {inPlan.has(m.course) && inPlan.has(m.names) ? (
                <>
                  The preclusion text NUSMods lists for <strong>{m.course}</strong> names <strong>{m.names}</strong>,
                  which is also in this plan: <q>{m.text}</q>
                </>
              ) : (
                <>
                  The preclusion text NUSMods lists for <strong>{m.course}</strong>, {where(m.course)}, names{' '}
                  <strong>{m.names}</strong>, {where(m.names)}: <q>{m.text}</q>
                </>
              )}
            </p>
            <Sourced id={QUOTE.precluded} />
          </li>
        ))}

        <li>
          <p className="pc-count">
            <strong>Prerequisites and co-requisites are not checked here.</strong> Each course card shows the text
            NUSMods lists, as written.
          </p>
          <Sourced id={QUOTE.requisites} />
        </li>
      </ul>

      {facts.status === 'error' ? (
        <p className="small muted">The rules file did not load, so only the counts are shown.</p>
      ) : null}
      <p className="small">
        <a href={buildHash('rules')}>All rules, with sources</a>
      </p>
    </section>
  );
}
