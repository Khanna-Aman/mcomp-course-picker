import { check } from '../lib/clash';
import type { Course } from '../lib/types';
import { verdictOf } from '../views/planner/verdict';
import { course, lesson } from './fixtures';

const thursday = course('FT5001', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
const overlapping = course('FT5002', [lesson('Lecture', '1', 'Thursday', '1900', '2100')]);
const friday = course('FT5003', [lesson('Lecture', '1', 'Friday', '1830', '2030')]);
const noLessons = course('FT5004', []);

function verdict(courses: Course[], extra: { unknown?: number; skipped?: number; skip?: string[] } = {}) {
  return verdictOf({
    courseCount: courses.length + (extra.unknown ?? 0),
    unknownCount: extra.unknown ?? 0,
    skippedCount: extra.skipped ?? 0,
    result: check({ semester: 2, courses, skip: extra.skip }),
  });
}

describe('verdictOf', () => {
  it('says nothing is chosen for an empty plan', () => {
    expect(verdict([])).toMatchObject({ kind: 'empty', heading: 'Nothing chosen yet' });
  });

  it('claims every class can be attended only when the check covered everything', () => {
    expect(verdict([thursday, friday])).toEqual({
      kind: 'fits',
      heading: 'No class clashes: every class can be attended',
      covered: true,
    });
  });

  it('narrows the claim when a course has no timetable', () => {
    expect(verdict([thursday, noLessons])).toEqual({
      kind: 'fits',
      heading: 'No class clashes among the classes checked',
      covered: false,
    });
  });

  it('narrows the claim when a code is not in the snapshot or a lesson is left out', () => {
    expect(verdict([thursday], { unknown: 1 }).heading).toBe('No class clashes among the classes checked');
    expect(verdict([thursday, friday], { skipped: 1, skip: ['FT5003|Lecture'] }).heading).toBe(
      'No class clashes among the classes checked',
    );
  });

  it('counts the clashes', () => {
    expect(verdict([thursday, overlapping])).toMatchObject({ kind: 'clash', heading: '1 clash' });
    const third = course('FT5005', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
    expect(verdict([thursday, overlapping, third])).toMatchObject({ kind: 'clash', heading: '3 clashes' });
  });

  it('does not report "no clashes" when nothing could be checked', () => {
    expect(verdict([noLessons])).toMatchObject({ kind: 'unchecked', heading: 'Nothing to check yet' });
    expect(verdict([], { unknown: 1 })).toMatchObject({ kind: 'unchecked' });
    expect(verdict([thursday], { skipped: 1, skip: ['FT5001|Lecture'] })).toMatchObject({ kind: 'unchecked' });
  });

  it('says the check did not finish when the search found no complete choice', () => {
    const result = { fits: false, assignment: {}, conflicts: [], notOffered: [], noTimetable: [] };
    expect(verdictOf({ courseCount: 3, unknownCount: 0, skippedCount: 0, result })).toMatchObject({
      kind: 'unfinished',
      heading: 'The check did not finish',
    });
  });
});
