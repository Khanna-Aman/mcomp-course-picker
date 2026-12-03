import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { GroupBadge } from '../../components/GroupBadge';
import type { Course } from '../../lib/types';
import { MAX_COURSES } from './blocks';
import { matchRank, searchCourses } from './fitRows';

const MAX_MATCHES = 8;

interface Props {
  /** Semester 2 courses that are not in the plan yet. */
  available: readonly Course[];
  /** Courses already in the plan, so the box can say "already in your plan". */
  inPlan: readonly Course[];
  /** Courses in the snapshot with no class this semester, so the box can say so. */
  notOffered: readonly Course[];
  semester: number;
  /** True when the plan holds as many courses as a plan can. */
  full: boolean;
  onAdd: (code: string) => void;
}

/** Type a code or part of a title, then pick a match with the arrow keys and Enter, or with a tap. */
export function CourseSearch({ available, inPlan, notOffered, semester, full, onAdd }: Props) {
  const id = useId();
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
    setAdded(`${course.code} added to your plan.`);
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
    message = `${added ? `${added} ` : ''}This planner holds up to ${MAX_COURSES} courses. Remove one to add another.`;
  } else if (typed) {
    if (total > matches.length) {
      message = `${total} courses match. Showing the first ${matches.length}: type more to narrow the list.`;
    } else if (total > 0) {
      message = total === 1 ? '1 course matches.' : `${total} courses match.`;
    } else {
      const already = inPlan.filter((c) => matchRank(c, typed) >= 0 && matchRank(c, typed) <= 2);
      const elsewhere = notOffered.filter((c) => matchRank(c, typed) === 0);
      if (already.length > 0) {
        message = `${already.map((c) => c.code).join(', ')}: already in your plan.`;
      } else if (elsewhere.length > 0) {
        message = `NUSMods lists no Semester ${semester} class for ${elsewhere.map((c) => c.code).join(', ')}.`;
      } else {
        message = `No Semester ${semester} course in this site's snapshot matches "${typed}". The snapshot does not hold every course on NUSMods: the About page says which codes it covers.`;
      }
    }
  }

  return (
    <div className="pl-search">
      <label className="pl-label" htmlFor={`${id}-input`}>
        Add a course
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
        Type a course code or part of a title. Arrow keys move through the matches; Enter adds one.
      </p>
      <p className="pl-search-status small" role="status">
        {message}
      </p>
      {showList && (
        <ul
          className="pl-options"
          role="listbox"
          id={`${id}-list`}
          aria-label={`Matching Semester ${semester} courses`}
        >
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
              <GroupBadge course={course} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
