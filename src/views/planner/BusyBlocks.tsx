import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Day } from '../../lib/types';
import { useStore } from '../../state/store';
import {
  BLOCK_DAYS,
  EMPTY_DRAFT,
  END_TIMES,
  MAX_BLOCKS,
  MAX_LABEL,
  START_TIMES,
  WEEKS_CHOICES,
  describeBlock,
  endAfter,
  validateBlock,
} from './blocks';
import type { BlockCheck, BlockDraft, WeeksChoice } from './blocks';
import { isRepeatClick } from './clicks';

/** Section C: commitments outside class (a job shift, a club, travel) that the clash check must work around. */
export function BusyBlocks() {
  const { plan, update } = useStore();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<BlockDraft>(EMPTY_DRAFT);
  const [problem, setProblem] = useState<Extract<BlockCheck, { ok: false }> | null>(null);
  const [said, setSaid] = useState('');

  const full = plan.blocks.length >= MAX_BLOCKS;
  const change = (patch: Partial<BlockDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setProblem(null);
    setSaid('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checked = validateBlock(draft, plan.blocks);
    if (!checked.ok) {
      setProblem(checked);
      setSaid('');
      return;
    }
    const block = checked.block;
    // The id is settled again inside the update, in case the plan changed in between.
    update((p) => {
      const again = validateBlock(draft, p.blocks);
      return again.ok ? { ...p, blocks: [...p.blocks, again.block] } : p;
    });
    setProblem(null);
    const dropped = checked.dropped.length
      ? ` Not read as teaching weeks 1 to 13, so left out: ${checked.dropped.join(', ')}.`
      : '';
    setSaid(`Added "${block.label}": ${describeBlock(block)}.${dropped}`);
    setDraft((d) => ({ ...EMPTY_DRAFT, day: d.day, startTime: d.startTime, endTime: d.endTime }));
    // The last block takes the form away, and the focus would go with it.
    if (plan.blocks.length + 1 >= MAX_BLOCKS) headingRef.current?.focus();
  };

  const remove = (blockId: string, label: string) => {
    update((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== blockId) }));
    setSaid(`Removed "${label}".`);
    setProblem(null);
    headingRef.current?.focus();
  };

  const invalid = (field: string) => (problem?.field === field ? true : undefined);

  return (
    <section className="pl-section" aria-labelledby="pl-blocks-heading">
      <div className="pl-head">
        <h3 id="pl-blocks-heading" ref={headingRef} tabIndex={-1}>
          Other commitments
        </h3>
        {plan.blocks.length > 0 && (
          <p className="small muted pl-count">
            {plan.blocks.length} of {MAX_BLOCKS} blocks
          </p>
        )}
      </div>
      {plan.blocks.length > 0 && (
        <ul className="pl-list">
          {plan.blocks.map((block) => (
            <li key={block.id} className="pl-block">
              <p className="pl-block-text">
                <strong>{block.label}</strong> <span className="code">{describeBlock(block)}</span>
              </p>
              <button
                type="button"
                className="button quiet small"
                aria-label={`Remove the block ${block.label}, ${describeBlock(block)}`}
                onClick={(event) => {
                  if (!isRepeatClick(event)) remove(block.id, block.label);
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="small pl-text-warn">This planner holds up to {MAX_BLOCKS} blocks. Remove one to add another.</p>
      ) : (
        // Folded until asked for, so on a phone the clash check is not below a form most readers do not need.
        <details className="fold pl-fold pl-block-add">
          <summary>Add a job, club or travel block</summary>
          <p className="small muted">
            The clash check picks classes that avoid a block where there is a choice, and reports a clash where there is
            none.
          </p>
          <form className="pl-block-form" onSubmit={submit} noValidate>
            <div className="pl-field pl-field-wide">
              <label className="pl-label" htmlFor={`${id}-label`}>
                Label
              </label>
              <input
                id={`${id}-label`}
                className="pl-input"
                type="text"
                maxLength={MAX_LABEL}
                autoComplete="off"
                aria-describedby={`${id}-label-hint`}
                aria-invalid={invalid('label')}
                value={draft.label}
                onChange={(event) => change({ label: event.target.value })}
              />
              <p id={`${id}-label-hint`} className="small muted">
                Up to {MAX_LABEL} characters. Left empty, the block is called "Busy".
              </p>
            </div>
            <div className="pl-field">
              <label className="pl-label" htmlFor={`${id}-day`}>
                Day
              </label>
              <select
                id={`${id}-day`}
                className="pl-select"
                aria-invalid={invalid('day')}
                value={draft.day}
                onChange={(event) => change({ day: event.target.value as Day })}
              >
                {BLOCK_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div className="pl-field">
              <label className="pl-label" htmlFor={`${id}-weeks`}>
                Weeks
              </label>
              <select
                id={`${id}-weeks`}
                className="pl-select"
                value={draft.weeksChoice}
                onChange={(event) => change({ weeksChoice: event.target.value as WeeksChoice })}
              >
                {WEEKS_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </div>
            {draft.weeksChoice === 'custom' && (
              <div className="pl-field pl-field-wide">
                <label className="pl-label" htmlFor={`${id}-custom`}>
                  Which weeks
                </label>
                <input
                  id={`${id}-custom`}
                  className="pl-input code"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  aria-describedby={`${id}-custom-hint`}
                  aria-invalid={invalid('weeks')}
                  value={draft.customWeeks}
                  onChange={(event) => change({ customWeeks: event.target.value })}
                />
                <p id={`${id}-custom-hint`} className="small muted">
                  Teaching weeks 1 to 13, typed like 1-6,8.
                </p>
              </div>
            )}
            <div className="pl-field">
              <label className="pl-label" htmlFor={`${id}-start`}>
                Start
              </label>
              <select
                id={`${id}-start`}
                className="pl-select code"
                aria-invalid={invalid('time')}
                value={draft.startTime}
                onChange={(event) =>
                  change({ startTime: event.target.value, endTime: endAfter(event.target.value, draft.endTime) })
                }
              >
                {START_TIMES.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
            <div className="pl-field">
              <label className="pl-label" htmlFor={`${id}-end`}>
                End
              </label>
              <select
                id={`${id}-end`}
                className="pl-select code"
                aria-invalid={invalid('time')}
                value={draft.endTime}
                onChange={(event) => change({ endTime: event.target.value })}
              >
                {END_TIMES.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
            <div className="pl-field pl-field-wide">
              <button type="submit" className="button pl-action">
                Add block
              </button>
            </div>
          </form>
        </details>
      )}

      <p className="small" role="status">
        {problem ? <span className="pl-text-clash">Not added. {problem.message}</span> : said}
      </p>
    </section>
  );
}
