import { useFacts } from '../hooks/useFacts';
import { notesFor, onlyFromNusmods } from '../lib/facts';
import { dateStamp } from '../lib/format';
import { SourceList } from './SourceList';

/**
 * Sourced notes about one course from the fact file: for example a difference
 * between the School of Computing schedule and NUSMods, or a class that falls
 * on a listed holiday. Renders nothing when there is no note.
 */
export function CourseNotes({ code }: { code: string }) {
  const facts = useFacts();
  if (facts.status !== 'ready') return null;
  const notes = notesFor(facts.file, code);
  if (notes.length === 0) return null;
  return (
    <div className="course-notes stack">
      <span className="sources-label">
        Notes from public sources, read {dateStamp(`${facts.file.readOn}T00:00:00+08:00`)}
      </span>
      <ul className="course-notes-list">
        {notes.map((n) => (
          <li key={n.id}>
            <p>{n.note}</p>
            {onlyFromNusmods(n.sources) ? (
              <p className="course-notes-origin">
                From NUSMods, a volunteer-run project that says it does not work for NUS.
              </p>
            ) : null}
            <SourceList sources={n.sources} />
          </li>
        ))}
      </ul>
    </div>
  );
}
