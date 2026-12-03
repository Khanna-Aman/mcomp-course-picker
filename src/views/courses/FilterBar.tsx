import { useId, useState } from 'react';
import { TOPICS } from '../../lib/cards';
import type { Topic } from '../../lib/cards';
import type { Semester } from '../../lib/types';
import { filtersChanged } from './logic';
import type { Filters, GroupFilter, LevelFilter } from './logic';

interface Props {
  filters: Filters;
  /** Takes an updater, so two changes in quick succession never overwrite each other. */
  onChange: (change: (current: Filters) => Filters) => void;
  topics: readonly Topic[];
  semester: Semester;
  /** False when the plan is empty, so there is nothing to fit a course beside. */
  planActive: boolean;
}

/** Phones start with the long filter list folded away; wider screens start with it open. */
function startsOpen(): boolean {
  try {
    return typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 720px)').matches;
  } catch {
    return true;
  }
}

interface CheckProps {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function Check({ label, hint, checked, disabled = false, onChange }: CheckProps) {
  const hintId = useId();
  return (
    <div className="co-check">
      <label>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={hintId}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{label}</span>
      </label>
      <p id={hintId} className="small muted">
        {hint}
      </p>
    </div>
  );
}

export function FilterBar({ filters, onChange, topics, semester, planActive }: Props) {
  const [open, setOpen] = useState(startsOpen);
  const moreId = useId();
  const set = (patch: Partial<Filters>) => onChange((current) => ({ ...current, ...patch }));
  const changed = filtersChanged({ ...filters, text: '' });
  const toggleTopic = (t: Topic) =>
    onChange((current) => ({
      ...current,
      topics: current.topics.includes(t) ? current.topics.filter((x) => x !== t) : [...current.topics, t],
    }));

  return (
    <form
      className="co-filters panel no-print"
      role="search"
      aria-label="Filter the course list"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="co-filter-top">
        <label className="co-field co-search">
          <span>Search code or title</span>
          <input
            type="search"
            value={filters.text}
            autoComplete="off"
            spellCheck={false}
            maxLength={60}
            onChange={(e) => set({ text: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="button co-filter-toggle"
          aria-expanded={open}
          aria-controls={moreId}
          onClick={() => setOpen((o) => !o)}
        >
          Filters{changed > 0 ? ` (${changed} set)` : ''}
        </button>
      </div>

      <div id={moreId} className="co-filter-more" hidden={!open}>
        <div className="co-filter-selects">
          <label className="co-field">
            <span>Group</span>
            <select value={filters.group} onChange={(e) => set({ group: e.target.value as GroupFilter })}>
              <option value="all">All groups</option>
              <option value="essential">IT50xx code</option>
              <option value="industry-readiness">Industry readiness</option>
              <option value="elective">Elective</option>
            </select>
          </label>
          <label className="co-field">
            <span>Level</span>
            <select
              value={String(filters.level)}
              onChange={(e) =>
                set({
                  level: e.target.value === 'all' ? 'all' : (Number(e.target.value) as Exclude<LevelFilter, 'all'>),
                })
              }
            >
              <option value="all">All levels</option>
              <option value="4000">Level 4000</option>
              <option value="5000">Level 5000</option>
            </select>
          </label>
        </div>

        <fieldset className="co-checks">
          <legend>Show only</legend>
          <Check
            label={`Offered in Semester ${semester}`}
            hint={`NUSMods lists the course for Semester ${semester}. Untick to see every course in the snapshot.`}
            checked={filters.offered}
            onChange={(offered) => set({ offered })}
          />
          <Check
            label="Evening lectures only"
            hint="Every lecture has a class that starts at 1800 or later. This looks at lectures, or at all lessons when the course has no lecture."
            checked={filters.evening}
            onChange={(evening) => set({ evening })}
          />
          <Check
            label="No exam listed"
            hint={`NUSMods lists no exam date for the Semester ${semester} class.`}
            checked={filters.noExam}
            onChange={(noExam) => set({ noExam })}
          />
          <Check
            label="Fits my plan"
            hint={
              planActive
                ? 'In your plan already, or neither its classes nor its exam clash with it.'
                : 'Your plan is empty, so there is nothing to fit a course beside. Add a course first.'
            }
            checked={filters.fits && planActive}
            disabled={!planActive}
            onChange={(fits) => set({ fits })}
          />
        </fieldset>

        {topics.length > 0 ? (
          <fieldset className="co-topics">
            <legend>Topics</legend>
            <div className="co-topic-buttons">
              {topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="co-topic-button"
                  aria-pressed={filters.topics.includes(t)}
                  onClick={() => toggleTopic(t)}
                >
                  {TOPICS[t]}
                </button>
              ))}
            </div>
            <p className="small muted">
              {filters.topics.length === 0
                ? 'No topic chosen. Topic tags are labels this site gave each course, not NUS categories.'
                : `Chosen: ${filters.topics.map((t) => TOPICS[t]).join(', ')}. A course matches if it has any of them.`}
            </p>
          </fieldset>
        ) : null}
      </div>
    </form>
  );
}
