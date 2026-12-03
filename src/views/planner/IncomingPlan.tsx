import type { Plan } from '../../lib/plan';
import { useStore } from '../../state/store';

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1 pinned class, 2 blocks": what a plan holds besides its courses. */
function extrasOf(plan: Plan): string {
  const pins = Object.keys(plan.pinned).length;
  return [
    pins > 0 ? count(pins, 'pinned class', 'pinned classes') : '',
    plan.skip.length > 0 ? count(plan.skip.length, 'lesson left out', 'lessons left out') : '',
    plan.blocks.length > 0 ? count(plan.blocks.length, 'block', 'blocks') : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function Contents({ plan }: { plan: Plan }) {
  const extras = extrasOf(plan);
  return (
    <>
      {plan.courses.length === 0
        ? 'no courses'
        : plan.courses.map((code, index) => (
            <span key={code}>
              {index > 0 ? ', ' : ''}
              <span className="code">{code}</span>
            </span>
          ))}
      {extras ? `; ${extras}` : ''}
    </>
  );
}

interface Props {
  /** Called after the reader has chosen, with a sentence that says what happened. */
  onChosen: (message: string) => void;
}

/** Section A: a link brought a plan that differs from the saved one. Nothing changes until the reader chooses. */
export function IncomingPlan({ onChosen }: Props) {
  const { plan, pendingPlan, acceptPending, dismissPending } = useStore();
  if (!pendingPlan) return null;
  const looksSame =
    pendingPlan.courses.join(',') === plan.courses.join(',') && extrasOf(pendingPlan) === extrasOf(plan);
  return (
    <section className="status warn pl-incoming no-print" aria-labelledby="pl-incoming-heading">
      <h3 id="pl-incoming-heading">The link you opened carries a different plan</h3>
      <p>It is not the plan in this browser. Nothing has changed yet.</p>
      <dl className="pl-incoming-plans">
        <div>
          <dt>In the link</dt>
          <dd>
            <Contents plan={pendingPlan} />
          </dd>
        </div>
        <div>
          <dt>In this browser</dt>
          <dd>
            <Contents plan={plan} />
          </dd>
        </div>
      </dl>
      {looksSame && (
        <p className="small">
          The two hold the same courses in the same order. They differ in which classes are pinned, which lessons are
          left out, or the details of a block.
        </p>
      )}
      <div className="row">
        <button
          type="button"
          className="button primary pl-action"
          onClick={() => {
            acceptPending();
            onChosen('The plan from the link is now your plan.');
          }}
        >
          Use the plan from the link
        </button>
        <button
          type="button"
          className="button pl-action"
          onClick={() => {
            dismissPending();
            onChosen('Your own plan was kept. The plan from the link was not used.');
          }}
        >
          Keep mine
        </button>
      </div>
      <p className="small">
        Using the plan from the link replaces the one in this browser. Courses you marked as taken stay as they are.
      </p>
    </section>
  );
}
