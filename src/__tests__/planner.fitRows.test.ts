import { check } from '../lib/clash';
import type { Selection } from '../lib/clash';
import { fitOf, sameClassCodes } from '../lib/fit';
import type { Course } from '../lib/types';
import {
  NO_FILTERS,
  byGroup,
  countFits,
  filterRows,
  fitNotes,
  matchRank,
  offeredCourses,
  searchCourses,
} from '../views/planner/fitRows';
import type { FitRow } from '../views/planner/fitRows';
import { course, lesson } from './fixtures';

function named(
  code: string,
  title: string,
  extra: Partial<Course> = {},
  lessons = [lesson('Lecture', '1', 'Monday', '1000', '1200')],
) {
  return { ...course(code, lessons), title, ...extra };
}

const deep = named('CS5242', 'Neural Networks and Deep Learning', {}, [
  lesson('Lecture', '1', 'Thursday', '1830', '2030'),
]);
const mining = named('CS5228', 'Knowledge Discovery and Data Mining', {}, [
  lesson('Lecture', '1', 'Thursday', '1900', '2100'),
]);
const dsa = named('IT5003', 'Data Structures and Algorithms', { group: 'essential' });
const typed = named('IT5100A', 'Industry Readiness: Typed Functional Programming', {
  group: 'industry-readiness',
  units: 2,
});
const nlp = named('CS4248', 'Natural Language Processing', { level: 4000 });
const pending = named('IS4010', 'Industry Internship Programme', { level: 4000 }, []);
const semesterOne = {
  ...course('IT5001', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1),
  group: 'essential' as const,
};
const all = [nlp, mining, deep, typed, dsa, pending, semesterOne];

function rowsFor(planCourses: Course[]): FitRow[] {
  const selection: Selection = { semester: 2, courses: planCourses };
  const result = check(selection);
  const inPlan = new Set(planCourses.map((c) => c.code));
  return offeredCourses(all, 2)
    .filter((c) => !inPlan.has(c.code))
    .map((c) => ({ course: c, fit: fitOf(selection, result, c) }));
}

describe('offeredCourses', () => {
  it('keeps the courses NUSMods lists for the semester, by group and then by code', () => {
    expect(offeredCourses(all, 2).map((c) => c.code)).toEqual([
      'IT5003',
      'IT5100A',
      'CS4248',
      'CS5228',
      'CS5242',
      'IS4010',
    ]);
  });
});

describe('matchRank and searchCourses', () => {
  it('matches a code whatever the case or spacing', () => {
    expect(matchRank(deep, 'cs5242')).toBe(0);
    expect(matchRank(deep, ' CS 5242 ')).toBe(0);
    expect(matchRank(deep, 'cs52')).toBe(1);
    expect(matchRank(deep, '5242')).toBe(2);
  });

  it('matches part of a title, and needs every typed word', () => {
    expect(matchRank(mining, 'data mining')).toBeGreaterThan(2);
    expect(matchRank(mining, 'mining data')).toBeGreaterThan(2);
    expect(matchRank(mining, 'data networks')).toBe(-1);
    expect(matchRank(deep, 'zebra')).toBe(-1);
    expect(matchRank(deep, '   ')).toBe(-1);
  });

  it('puts code matches before title matches', () => {
    const found = searchCourses(all, 'it5', 8);
    expect(found.matches.map((c) => c.code)).toEqual(['IT5001', 'IT5003', 'IT5100A']);
  });

  it('puts a word-start match before a match inside a word', () => {
    const inside = named('CS4999', 'Metadata Design');
    const found = searchCourses([inside, mining, dsa], 'data', 8);
    expect(found.matches.map((c) => c.code)).toEqual(['IT5003', 'CS5228', 'CS4999']);
  });

  it('caps the list and still reports how many matched', () => {
    const found = searchCourses(all, 'i', 2);
    expect(found.matches).toHaveLength(2);
    expect(found.total).toBeGreaterThan(2);
  });

  it('returns nothing for an empty box', () => {
    expect(searchCourses(all, '', 8)).toEqual({ matches: [], total: 0 });
  });
});

describe('filterRows and countFits', () => {
  const rows = rowsFor([deep]);

  it('uses the fit that fitOf gives each course', () => {
    const kinds = Object.fromEntries(rows.map((r) => [r.course.code, r.fit.kind]));
    expect(kinds).toEqual({
      IT5003: 'fits',
      IT5100A: 'fits',
      CS4248: 'fits',
      CS5228: 'clash',
      IS4010: 'no-timetable',
    });
  });

  it('counts the courses that fit and the ones that cannot be checked', () => {
    expect(countFits(rows)).toEqual({ total: 5, fits: 3, unchecked: 1 });
  });

  it('shows everything with no filter', () => {
    expect(filterRows(rows, NO_FILTERS)).toHaveLength(5);
  });

  it('can show only the courses that fit', () => {
    const shown = filterRows(rows, { ...NO_FILTERS, onlyFit: true });
    expect(shown.map((r) => r.course.code)).toEqual(['IT5003', 'IT5100A', 'CS4248']);
  });

  it('filters by group, by level and by text, together', () => {
    expect(filterRows(rows, { ...NO_FILTERS, group: 'essential' }).map((r) => r.course.code)).toEqual(['IT5003']);
    expect(filterRows(rows, { ...NO_FILTERS, level: 4000 }).map((r) => r.course.code)).toEqual(['CS4248', 'IS4010']);
    expect(filterRows(rows, { ...NO_FILTERS, level: 4000, onlyFit: true }).map((r) => r.course.code)).toEqual([
      'CS4248',
    ]);
    expect(filterRows(rows, { ...NO_FILTERS, query: 'data' }).map((r) => r.course.code)).toEqual(['IT5003', 'CS5228']);
    expect(filterRows(rows, { ...NO_FILTERS, query: 'data', group: 'elective', level: 4000 })).toEqual([]);
  });

  it('groups the rows by bucket and leaves out empty buckets', () => {
    expect(byGroup(rows).map((g) => [g.group, g.rows.length])).toEqual([
      ['essential', 1],
      ['industry-readiness', 1],
      ['elective', 3],
    ]);
    expect(byGroup(filterRows(rows, { ...NO_FILTERS, group: 'elective' })).map((g) => g.group)).toEqual(['elective']);
  });

  it('says every course with a timetable fits an empty plan', () => {
    expect(countFits(rowsFor([]))).toEqual({ total: 6, fits: 5, unchecked: 1 });
  });
});

describe('sameClassCodes', () => {
  const undergraduate = named('CS4225', 'Big Data Systems for Data Science', { aliases: ['CS5425'] });
  const graduate = named('CS5425', 'Big Data Systems for Data Science', { aliases: [] });

  it('names a plan course that is another code for the same class, whichever side lists the alias', () => {
    expect(sameClassCodes(undergraduate, [graduate, dsa])).toEqual(['CS5425']);
    expect(sameClassCodes(graduate, [undergraduate, dsa])).toEqual(['CS4225']);
  });

  it('is empty when no code in the plan is an alias', () => {
    expect(sameClassCodes(undergraduate, [dsa, mining])).toEqual([]);
    expect(sameClassCodes(undergraduate, [undergraduate])).toEqual([]);
  });

  it('puts the same-class sentence in the fit line instead of an ordinary clash', () => {
    const selection: Selection = { semester: 2, courses: [graduate, deep] };
    const fit = fitOf(selection, check(selection), undergraduate);
    expect(fit.kind).toBe('clash');
    expect(fit.sameClass).toEqual(['CS5425']);
    expect(fit.text).toBe('NUSMods lists it as another code for CS5425');
    // The fit list prints the line once: the page adds no sentence of its own.
    expect(fitNotes(fit, false)).toBe('NUSMods lists it as another code for CS5425');
  });
});
