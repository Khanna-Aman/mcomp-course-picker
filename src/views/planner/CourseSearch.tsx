import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { GroupBadge } from '../../components/GroupBadge';
import { TakenBadge } from '../../components/TakenBadge';
import { MAX_TAKEN } from '../../lib/plan';
import type { Course } from '../../lib/types';
import { MAX_COURSES } from './blocks';
import { matchRank, searchCourses } from './fitRows';

const MAX_MATCHES = 8;

/**
 * "plan": add a Semester 2 course to the plan. "taken": mark any course in the
 * snapshot as taken in an earlier semester. The box works the same way; only
 * its words differ.
 */
export type SearchMode = 'plan' | 'taken';

interface Words {
  label: string;
  placeholder: string;
  hint: string;
  added: (code: string) => string;
  full: string;
  already: (codes: string) => string;
  noMatch: (typed: string, semester: number) => string;
  list: (semester: number) => string;
}

const WORDS: Record<SearchMode, Words> = {
  plan: {
    label: 'Add a course',
    placeholder: 'for example: IT5003 or data mining',
    hint: 'Tap a match to add it, or use the arrow keys and Enter.',
    added: (code) => `${code} added to your plan.`,
    full: `This planner holds up to ${MAX_COURSES} courses. Remove one to add another.`,
    already: (codes) => `${codes}: already in your plan.`,
    noMatch: (typed, semester) =>
      `No Semester ${semester} course in this site's snapshot matches "${typed}". The snapshot does not hold every course on NUSMods: the About page says which codes it covers.`,
    list: (semester) => `Matching Semester ${semester} courses`,
  },
  taken: {
    label: 'Another course you have taken',
    placeholder: 'for example: CS5228',
    hint: 'Tap a match to mark it, or use the arrow keys and Enter.',
    added: (code) => `${code} marked as taken.`,
    full: `This site keeps up to ${MAX_TAKEN} courses marked as taken. Remove one to add another.`,
    already: (codes) => `${codes}: already marked as taken.`,
    noMatch: (typed) =>
      `No course in this site's snapshot matches "${typed}". The snapshot does not hold every course on NUSMods: the About page says which codes it covers.`,
    list: () => 'Matching courses',
  },
};

interface Props {
  /** The courses the box can offer: Semester 2 courses not in the plan, or courses not yet marked as taken. */
  available: readonly Course[];
  /** Courses already in the plan (or already marked as taken), so the box can say so. */
  inPlan: readonly Course[];
  /** Courses in the snapshot with no class this semester, so the box can say so. Empty in "taken" mode. */
  notOffered: readonly Course[];
  semester: number;
  /** True when the list holds as many courses as it can. */
  full: boolean;
  onAdd: (code: string) => void;
  mode?: SearchMode;
  /** Shows the Taken badge beside a match the student marked as taken. */
  isTaken?: (code: string) => boolean;
}

/** Type a code or part of a title, then pick a match with the arrow keys and Enter, or with a tap. */
export function CourseSearch({
  available,
  inPlan,
  notOffered,
  semester,
  full,
  onAdd,
  mode = 'plan',
  isTaken = () => false,
}: Props) {
  const id = useId();
  const words = WORDS[mode];
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [added, setAdded] = useState('');

  const found = useMemo(() => searchCourses(available, query, MAX_MATCHES), [available, query]);
  const { matches, total } = found;
  const typed = query.trim();
  const showList = open && !full && matches.length > 0;
  const current = Math.min(active, Math.max(0, matches.length - 1));

  const add = (course: Course) => {
    onAdd(course.code);
    setAdded(words.added(course.code));
    setQuery('');
    setActive(0);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (matches.length === 0) return;
      event.preventDefault();
      if (!showList) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      if (!showList) return;
      event.preventDefault();
      add(matches[current]);
    } else if (event.key === 'Escape') {
      if (showList) {
        event.preventDefault();
        setOpen(false);
      } else if (query) {
        setQuery('');
      }
    }
  };

  let message = added;
  if (full) {
    message = `${added ? `${added} ` : ''}${words.full}`;
  } else if (typed) {
    if (total > matches.length) {
      message = `${total} courses match. Showing the first ${matches.length}: type more to narrow the list.`;
    } else if (total > 0) {
      message = total === 1 ? '1 course matches.' : `${total} courses match.`;
    } else {
      const already = inPlan.filter((c) => matchRank(c, typed) >= 0 && matchRank(c, typed) <= 2);
      const elsewhere = notOffered.filter((c) => matchRank(c, typed) === 0);
      if (already.length > 0) {
        message = words.already(already.map((c) => c.code).join(', '));
      } else if (elsewhere.length > 0) {
        message = `NUSMods lists no Semester ${semester} class for ${elsewhere.map((c) => c.code).join(', ')}.`;
      } else {
        message = words.noMatch(typed, semester);
      }
    }
  }

  return (
    <div className="pl-search">
      <label className="pl-label" htmlFor={`${id}-input`}>
        {words.label}
      </label>
      <input
        id={`${id}-input`}
        className="pl-input"
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? `${id}-list` : undefined}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${id}-option-${current}` : undefined}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={words.placeholder}
        value={query}
        // Read-only, not disabled, at the limit: a disabled box would drop the keyboard focus it holds.
        readOnly={full}
        aria-disabled={full || undefined}
        onChange={(event) => {
          if (full) return;
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
          setAdded('');
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      />
      <p id={`${id}-hint`} className="small muted">
        {words.hint}
      </p>
      <p className="pl-search-status small" role="status">
        {message}
      </p>
      {showList && (
        <ul className="pl-options" role="listbox" id={`${id}-list`} aria-label={words.list(semester)}>
          {matches.map((course, index) => (
            <li
              key={course.code}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === current}
              className={index === current ? 'pl-option pl-option-active' : 'pl-option'}
              // Keeps the focus in the text box, so the list does not close before the click lands.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => add(course)}
            >
              <span className="code pl-option-code">{course.code}</span>
              <span className="pl-option-title">{course.title}</span>
              <span className="pl-option-badges">
                <GroupBadge course={course} />
                {isTaken(course.code) ? <TakenBadge /> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
