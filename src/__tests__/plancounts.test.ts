import { codesIn, planCounts } from '../lib/plancounts';
import type { Course } from '../lib/types';
import { course } from './fixtures';

const make = (code: string, over: Partial<Course> = {}): Course => ({ ...course(code, []), ...over });

describe('codesIn', () => {
  it('finds course codes in NUSMods requisite text, once each', () => {
    expect(
      codesIn('If undertaking a Graduate Degree THEN must not have completed 1 of BT5126/CS5228/IS5126, CS5228'),
    ).toEqual(['BT5126', 'CS5228', 'IS5126']);
    expect(codesIn('must be enrolled in 1 of IT5001/IT5001X')).toEqual(['IT5001', 'IT5001X']);
    expect(codesIn('No codes here, only 2026 and AY2026')).toEqual([]);
  });
});

describe('planCounts', () => {
  it('adds units and sorts courses into the three groups', () => {
    const counts = planCounts([
      make('IT5003', { group: 'essential' }),
      make('IT5100A', { group: 'industry-readiness', units: 2 }),
      make('IT5100B', { group: 'industry-readiness', units: 2 }),
      make('CS5242'),
      make('CS4248', { level: 4000 }),
    ]);
    expect(counts.courses).toBe(5);
    expect(counts.units).toBe(16);
    expect(counts.byGroup.essential).toEqual({ codes: ['IT5003'], units: 4 });
    expect(counts.byGroup['industry-readiness']).toEqual({ codes: ['IT5100A', 'IT5100B'], units: 4 });
    expect(counts.byGroup.elective).toEqual({ codes: ['CS5242', 'CS4248'], units: 8 });
    expect(counts.level4000Electives).toEqual(['CS4248']);
  });

  it('is all zeros for an empty plan', () => {
    const counts = planCounts([]);
    expect(counts).toMatchObject({
      courses: 0,
      units: 0,
      level4000Electives: [],
      sameClass: [],
      preclusionMentions: [],
    });
  });

  it('counts a course listed twice once', () => {
    expect(planCounts([make('CS5242'), make('CS5242')]).units).toBe(4);
  });

  it('does not count a level-4000 code outside the electives', () => {
    expect(planCounts([make('IT4999', { group: 'essential', level: 4000 })]).level4000Electives).toEqual([]);
  });

  it('finds the same class under two codes, whichever side lists the alias', () => {
    const both = planCounts([
      make('CS5425', { aliases: ['CS4225'] }),
      make('CS4225', { aliases: ['CS5425'], level: 4000 }),
    ]);
    expect(both.sameClass).toEqual([['CS4225', 'CS5425']]);
    const oneSided = planCounts([make('CS5425'), make('CS4225', { aliases: ['CS5425'], level: 4000 })]);
    expect(oneSided.sameClass).toEqual([['CS4225', 'CS5425']]);
  });

  it('reports a preclusion text that names another course in the plan', () => {
    const text = 'If undertaking a Graduate Degree Coursework THEN must not have completed 1 of BT5126/CS5228/IS5126';
    const counts = planCounts([
      make('IT5006', { group: 'essential', preclusion: text }),
      make('CS5228'),
      make('CS5242'),
    ]);
    expect(counts.preclusionMentions).toEqual([{ course: 'IT5006', names: 'CS5228', text }]);
  });

  it('does not match a code that is only part of a longer code', () => {
    const counts = planCounts([make('IT5002', { preclusion: 'must not have completed IT5001X' }), make('IT5001')]);
    expect(counts.preclusionMentions).toEqual([]);
  });
});
