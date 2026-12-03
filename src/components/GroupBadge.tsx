import type { Course, CourseGroup } from '../lib/types';

/**
 * Named by code, not by degree rule, for IT50xx: Annex A does not list every
 * IT50xx code (IT5010 is not in it), so "Essential" would be this site's ruling.
 */
const LABEL: Record<CourseGroup, string> = {
  essential: 'IT50xx code',
  'industry-readiness': 'Industry readiness',
  elective: 'Elective',
};

/** The group this site sorts a course code into, with its level and units. Always text, never colour alone. */
export function GroupBadge({ course }: { course: Pick<Course, 'group' | 'level' | 'units'> }) {
  return (
    <span className={`badge badge-${course.group}`}>
      {LABEL[course.group]}
      {course.group === 'elective' ? `, level ${course.level}` : ''} · {course.units}{' '}
      {course.units === 1 ? 'unit' : 'units'}
    </span>
  );
}
