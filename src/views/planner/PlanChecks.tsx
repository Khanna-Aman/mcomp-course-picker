import { useMemo } from 'react';
import { Sourced } from '../../components/Sourced';
import { useFacts } from '../../hooks/useFacts';
import { offeringFor } from '../../lib/clash';
import { planCounts } from '../../lib/plancounts';
import { buildHash } from '../../lib/route';
import { useStore } from '../../state/store';
import { joinList } from '../courses/logic';
import '../../styles/planchecks.css';

/**
 * The plan's own numbers, each set beside what a public page says about that
 * number. The site counts; it does not rule on whether a plan is allowed. The
 * sourced sentences come from the fact file by id, never from this component.
 */

/** The fact id quoted beside each row. A row whose fact is missing from the fact file shows no quote. */
const QUOTE = {
  load: 'electives-load-min-max',
  level4000: 'electives-level-4000-cap',
  readiness: 'capstone-two-options',
  sameClass: 'electives-paired-codes',
  precluded: 'electives-precluded',
  requisites: 'structure-essential-requisites',
} as const;

function list(codes: readonly string[]): string {
  return codes.length ? ` (${joinList(codes)})` : '';
}

export function PlanChecks() {
  const { planCourses, semester } = useStore();
  const facts = useFacts();
  const counts = useMemo(() => planCounts(planCourses), [planCourses]);
  if (counts.courses === 0) return null;

  const readiness = counts.byGroup['industry-readiness'];
  const notOffered = planCourses.filter((c) => offeringFor(c, semester) === undefined).map((c) => c.code);
  return (
    <section className="pc panel stack" aria-labelledby="pc-heading">
      <h3 id="pc-heading">Your plan beside the published rules</h3>
      <p className="small muted">
        The counts are arithmetic on the courses above. This site does not decide whether a plan is allowed. It only
        sees this Semester {semester} plan: Units from earlier semesters are not in these counts.
      </p>

      <ul className="pc-rows">
        <li>
          <p className="pc-count">
            <strong>{counts.units} Units</strong> across {counts.courses} {counts.courses === 1 ? 'course' : 'courses'},
            as NUSMods lists them
            {notOffered.length > 0
              ? `, including ${joinList(notOffered)}, which NUSMods lists with no Semester ${semester} class`
              : ''}
            . This site&apos;s snapshot holds no CP course, so neither CP5105 nor CP5106 is in this count.
          </p>
          <Sourced id={QUOTE.load} />
        </li>

        <li>
          <p className="pc-count">
            <strong>
              {counts.level4000Electives.length} level-4000{' '}
              {counts.level4000Electives.length === 1 ? 'elective' : 'electives'}
            </strong>
            {list(counts.level4000Electives)} in this plan.
          </p>
          <Sourced id={QUOTE.level4000} />
        </li>

        <li>
          <p className="pc-count">
            <strong>
              {readiness.codes.length} Industry Readiness {readiness.codes.length === 1 ? 'course' : 'courses'}
            </strong>
            {list(readiness.codes)}, {readiness.units} Units.
          </p>
          <Sourced id={QUOTE.readiness} />
        </li>

        {counts.sameClass.map(([a, b]) => (
          <li key={`${a}-${b}`} className="pc-flag">
            <p className="pc-count">
              <strong>
                {a} and {b}
              </strong>{' '}
              are both in this plan, and NUSMods lists one as another code for the other.
            </p>
            <Sourced id={QUOTE.sameClass} />
          </li>
        ))}

        {counts.preclusionMentions.map((m) => (
          <li key={`${m.course}-${m.names}`} className="pc-flag">
            <p className="pc-count">
              The preclusion text NUSMods lists for <strong>{m.course}</strong> names <strong>{m.names}</strong>, which
              is also in this plan: <q>{m.text}</q>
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
