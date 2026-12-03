import type { CheckResult } from '../../lib/clash';
import { examStart } from '../../lib/format';
import { buildHash } from '../../lib/route';
import type { Plan } from '../../lib/plan';
import type { Semester } from '../../lib/types';
import { clashPairs, joinList } from './logic';

interface Props {
  plan: Plan;
  semester: Semester;
  /** check() of the plan on its own. Null when the plan is empty. */
  result: CheckResult | null;
  unknownCodes: readonly string[];
  known: (code: string) => boolean;
  /** The other codes NUSMods lists for a course's class, so two codes for one class are named as that. */
  aliasesOf?: (code: string) => readonly string[];
}

/** The most pairs or exams one note names. The planner lists every one. */
const NAMED = 4;

/** "CS5242|Lecture" with its pinned class as "CS5242 Lecture class 9". */
function pinName(key: string, pinned: Readonly<Record<string, string>>): string {
  const classNo = Object.prototype.hasOwnProperty.call(pinned, key) ? pinned[key] : '';
  return `${key.replace('|', ' ')}${classNo ? ` class ${classNo}` : ''}`;
}

function more(total: number): string {
  return total > NAMED ? `, and ${total - NAMED} more` : '';
}

/**
 * What the fit lines on the cards are measured against, and every reason a
 * fit line could be less than exact. Each case gets a sentence.
 */
export function PlanStrip({ plan, semester, result, unknownCodes, known, aliasesOf }: Props) {
  if (!result) {
    return (
      <p className="co-plan muted">
        Your plan is empty. Add a course and each card will say whether it clashes with your plan.
      </p>
    );
  }

  const notes: string[] = [];
  if (unknownCodes.length > 0) {
    notes.push(
      `${joinList(unknownCodes)} ${unknownCodes.length === 1 ? 'is' : 'are'} in your plan but not in the NUSMods snapshot, so the fit lines leave ${unknownCodes.length === 1 ? 'it' : 'them'} out.`,
    );
  }
  if (result.notOffered.length > 0) {
    notes.push(
      `NUSMods lists no Semester ${semester} class for ${joinList(result.notOffered)}, so the fit lines leave ${result.notOffered.length === 1 ? 'it' : 'them'} out.`,
    );
  }
  if (result.noTimetable.length > 0) {
    notes.push(
      `No timetable on NUSMods for ${joinList(result.noTimetable)}, so nothing can be checked against ${result.noTimetable.length === 1 ? 'it' : 'them'}.`,
    );
  }
  if (result.unknownPins.length > 0) {
    const pins = result.unknownPins.map((key) => pinName(key, plan.pinned));
    notes.push(
      pins.length === 1
        ? `A class you pinned is not in the NUSMods snapshot (${pins[0]}), so that pin was ignored.`
        : `Classes you pinned are not in the NUSMods snapshot (${joinList(pins)}), so those pins were ignored.`,
    );
  }
  if (!result.fits) {
    const pairs = clashPairs(result.conflicts, aliasesOf);
    const named = pairs.length > 0 ? ` Overlapping: ${pairs.slice(0, NAMED).join('; ')}${more(pairs.length)}.` : '';
    notes.push(
      `Your plan already clashes with itself.${named} "Adds no new clash" on a card means the course adds nothing to that.`,
    );
  }
  if (result.examClashes.length > 0) {
    const exams = result.examClashes
      .slice(0, NAMED)
      .map((e) => `${e.a} (${examStart(e.aStart)}) and ${e.b} (${examStart(e.bStart)})`);
    const assumed = result.examClashes.some((e) => e.assumedDuration)
      ? ' NUSMods lists no length for at least one exam, so two hours were assumed.'
      : '';
    notes.push(`Exams in your plan overlap: ${exams.join('; ')}${more(result.examClashes.length)}.${assumed}`);
  }
  if (result.approximate) {
    notes.push(
      'A lesson in your plan has no list of week numbers on NUSMods, so every week was assumed. A clash shown may not be real.',
    );
  }
  if (!result.searchComplete) {
    notes.push('The check of your plan stopped at its safety limit, so the fit lines are a best effort.');
  }

  const blocks = plan.blocks.length;

  return (
    <section className="co-plan" aria-label="Your plan">
      <div className="co-plan-row">
        <span className="co-lead">Your plan:</span>
        {plan.courses.length === 0 ? <span>no courses</span> : null}
        {plan.courses.length > 0 ? (
          <ul className="co-plan-codes">
            {plan.courses.map((code) => (
              <li key={code}>
                {known(code) ? (
                  <a href={buildHash('courses', code)}>
                    <span className="code marked">{code}</span>
                  </a>
                ) : (
                  <span className="code">{code} (not in snapshot)</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {blocks > 0 ? (
          <span>
            and {blocks} busy {blocks === 1 ? 'block' : 'blocks'}
          </span>
        ) : null}
        <a className="co-plan-open" href={buildHash('planner')}>
          Open the planner
        </a>
      </div>
      <p className="small muted">Each card says whether it clashes with this.</p>
      {notes.length > 0 ? (
        <ul className={`co-plan-notes status ${result.fits ? 'warn' : 'clash'}`}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
