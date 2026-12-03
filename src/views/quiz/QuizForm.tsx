import type { ReactNode } from 'react';
import { TOPICS } from '../../lib/cards';
import type { Topic } from '../../lib/cards';
import { MAX_OTHER_TOPICS, POINTS } from '../../lib/quiz';
import type { Answers } from '../../lib/quiz';
import { buildHash } from '../../lib/route';
import { QUIZ_DAYS, toggled } from './answers';
import { pointsText } from './reasons';

interface Option<T extends string> {
  value: T;
  label: string;
}

const TIME: Option<Answers['time']>[] = [
  { value: 'evening', label: 'Evening' },
  { value: 'daytime', label: 'Daytime' },
  { value: 'any', label: 'No preference' },
];
const EXAM: Option<Answers['exam']>[] = [
  { value: 'none', label: 'Prefer no final exam listed' },
  { value: 'any', label: 'No preference' },
];

interface QuestionProps {
  id: string;
  number?: number;
  legend: string;
  hint: ReactNode;
  children: ReactNode;
}

/** One question: a fieldset whose legend is the question and whose hint is read out with it. */
function Question({ id, number, legend, hint, children }: QuestionProps) {
  return (
    <fieldset className="qz-question" aria-describedby={`${id}-hint`}>
      <legend className="qz-legend">
        {number !== undefined && <span className="qz-number code">{number}</span>}
        {number !== undefined && ' '}
        {legend}
      </legend>
      <p id={`${id}-hint`} className="qz-hint muted small">
        {hint}
      </p>
      {children}
    </fieldset>
  );
}

/** The words of one option. The inner span is inline, so the highlighter follows the text when it wraps. */
function Text({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="qz-option-text">
      <span className={on ? 'marked' : undefined}>{children}</span>
    </span>
  );
}

interface ChoiceProps<T extends string> {
  name: string;
  value: T;
  options: Option<T>[];
  onPick: (value: T) => void;
}

/** Radio buttons. A picked answer is highlighted; "No preference" is the resting state and is not. */
function Choice<T extends string>({ name, value, options, onPick }: ChoiceProps<T>) {
  return (
    <div className="qz-options">
      {options.map((o) => (
        <label key={o.value} className="qz-option">
          <input type="radio" name={name} checked={value === o.value} onChange={() => onPick(o.value)} />
          <Text on={value === o.value && o.value !== 'any'}>{o.label}</Text>
        </label>
      ))}
    </div>
  );
}

interface Props {
  answers: Answers;
  /** The topics to offer, in display order. */
  topics: readonly Topic[];
  /** False when the browser refused to keep the answers for this tab. */
  kept: boolean;
  /** Called with a change to apply to the current answers, so two quick changes cannot overwrite each other. */
  onChange: (change: (current: Answers) => Answers) => void;
  onClear: () => void;
  onShowList: () => void;
}

export function QuizForm({ answers, topics, kept, onChange, onClear, onShowList }: Props) {
  const set = (part: Partial<Answers>) => onChange((current) => ({ ...current, ...part }));
  const worth = (points: number) => `Worth ${pointsText(points)}.`;

  return (
    <form className="qz-form panel" aria-labelledby="qz-form-title" onSubmit={(e) => e.preventDefault()}>
      <h3 id="qz-form-title">Your answers</h3>

      <Question
        id="qz-topics"
        number={1}
        legend="Topics you want"
        hint={
          <>
            The first topic a course lists counts as its main topic: {pointsText(POINTS.mainTopic)}. At most{' '}
            {MAX_OTHER_TOPICS} further matching topics score, {pointsText(POINTS.otherTopic)} each.
          </>
        }
      >
        <div className="qz-topics">
          {topics.map((t) => (
            <label key={t} className="qz-option">
              <input
                type="checkbox"
                checked={answers.topics.includes(t)}
                onChange={() => onChange((current) => ({ ...current, topics: toggled(current.topics, t, topics) }))}
              />
              <Text on={answers.topics.includes(t)}>{TOPICS[t]}</Text>
            </label>
          ))}
        </div>
        {topics.length === 0 && (
          <p className="small">No course on the list has a topic tag, so there is no topic to tick.</p>
        )}
      </Question>

      <Question
        id="qz-time"
        number={2}
        legend="When lectures should be"
        hint={<>Evening means a lecture that starts at 1800 or later. {worth(POINTS.time)}</>}
      >
        <Choice name="qz-time" value={answers.time} options={TIME} onPick={(time) => set({ time })} />
      </Question>

      <Question
        id="qz-exam"
        number={3}
        legend="Final exam"
        hint={<>Judged from the exam dates NUSMods lists. {worth(POINTS.exam)}</>}
      >
        <Choice name="qz-exam" value={answers.exam} options={EXAM} onPick={(exam) => set({ exam })} />
      </Question>

      <Question
        id="qz-days"
        number={4}
        legend="Days to keep free of class"
        hint={
          <>A course scores if its classes can be picked so none falls on a day you tick. {worth(POINTS.freeDay)}</>
        }
      >
        <div className="qz-options">
          {QUIZ_DAYS.map((d) => (
            <label key={d} className="qz-option">
              <input
                type="checkbox"
                checked={answers.freeDays.includes(d)}
                onChange={() =>
                  onChange((current) => ({ ...current, freeDays: toggled(current.freeDays, d, QUIZ_DAYS) }))
                }
              />
              <Text on={answers.freeDays.includes(d)}>{d}</Text>
            </label>
          ))}
        </div>
      </Question>

      <Question
        id="qz-filter"
        legend="Filter"
        hint={
          <>
            Not a scoring question. It takes courses off the list and gives no points. Courses you mark as taken in the{' '}
            <a href={buildHash('planner')}>Planner</a> are left out too, unless you ask to see them. This site keeps
            degree rules on the <a href={buildHash('rules')}>Rules page</a>, not here.
          </>
        }
      >
        <div className="qz-options">
          <label className="qz-option">
            <input
              type="checkbox"
              checked={answers.level5000Only}
              onChange={() => onChange((current) => ({ ...current, level5000Only: !current.level5000Only }))}
            />
            <Text on={answers.level5000Only}>Leave out level-4000 courses</Text>
          </label>
        </div>
      </Question>

      {!kept && (
        <p className="qz-unkept status warn small" role="status">
          This browser did not let the site keep your answers. They last until you reload or leave this page.
        </p>
      )}

      <div className="qz-form-actions no-print">
        <button type="button" className="button primary qz-jump" onClick={onShowList}>
          Show my shortlist
        </button>
        <button type="button" className="button" onClick={onClear}>
          Clear my answers
        </button>
      </div>
    </form>
  );
}
