/**
 * Shown wherever a course the student marked as taken appears. It repeats
 * what the student said and nothing more: the site does not know the grade,
 * or whether the course counted toward anything.
 */
export function TakenBadge() {
  return (
    <span className="badge badge-taken">
      <span className="visually-hidden">Marked as </span>Taken
    </span>
  );
}
