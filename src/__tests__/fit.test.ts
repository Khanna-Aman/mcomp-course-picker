import { check } from '../lib/clash';
import type { Selection } from '../lib/clash';
import { describeConflict, fitOf } from '../lib/fit';
import type { BusyBlock, Course } from '../lib/types';
import { ALL_WEEKS, course, lesson } from './fixtures';

const base = (courses: Course[], blocks: BusyBlock[] = []): Selection => ({ semester: 2, courses, blocks });
const fit = (sel: Selection, candidate: Course) => fitOf(sel, check(sel), candidate);

const thursday = course('FT5001', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
const job: BusyBlock = { id: 'b1', label: 'Job', day: 'Tuesday', startTime: '1800', endTime: '2000', weeks: ALL_WEEKS };

describe('describeConflict', () => {
  it('names both lessons, the times and the shared weeks', () => {
    const half = course('FT5002', [lesson('Lecture', '2', 'Thursday', '1900', '2100', [7, 8, 9])]);
    const res = check(base([thursday, half]));
    expect(describeConflict(res.conflicts[0])).toBe(
      'FT5001 Lecture class 1, Thu 1830 to 2030 overlaps FT5002 Lecture class 2, Thu 1900 to 2100 in weeks 7 to 9',
    );
  });

  it('describes a busy block by its label', () => {
    const tue = course('FT5003', [lesson('Tutorial', '1', 'Tuesday', '1900', '2000', [4])]);
    const res = check(base([tue], [job]));
    expect(describeConflict(res.conflicts[0])).toBe(
      'your block "Job", Tue 1800 to 2000 overlaps FT5003 Tutorial class 1, Tue 1900 to 2000 in week 4',
    );
  });
});

describe('fitOf', () => {
  it('says a course already chosen is in the plan', () => {
    expect(fit(base([thursday]), thursday)).toMatchObject({ kind: 'in-plan', text: 'In your plan' });
  });

  it('separates not offered from no timetable yet', () => {
    const sem1 = course('FT5010', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1);
    expect(fit(base([thursday]), sem1)).toMatchObject({
      kind: 'not-offered',
      text: 'NUSMods lists no Semester 2 class',
    });
    expect(fit(base([thursday]), course('FT5011', []))).toMatchObject({ kind: 'no-timetable' });
  });

  it('reports a fit, picking a class that avoids the plan', () => {
    const flexible = course('FT5020', [
      lesson('Lecture', '1', 'Thursday', '1900', '2100'),
      lesson('Lecture', '2', 'Friday', '1900', '2100'),
    ]);
    expect(fit(base([thursday]), flexible)).toMatchObject({
      kind: 'fits',
      text: 'No clash with your plan',
      conflicts: [],
    });
  });

  it('names the course, day and weeks it clashes with', () => {
    const clashing = course('FT5030', [lesson('Lecture', '1', 'Thursday', '1900', '2100', [1, 2, 3])]);
    const f = fit(base([thursday]), clashing);
    expect(f.kind).toBe('clash');
    expect(f.text).toBe('Clashes with FT5001 on Thu (weeks 1 to 3)');
    expect(f.conflicts).toHaveLength(1);
  });

  it('names a busy block it clashes with', () => {
    const tue = course('FT5031', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]);
    expect(fit(base([], [job]), tue).text).toBe('Clashes with your block "Job" on Tue (every week)');
  });

  it('shortens a long list of clashes', () => {
    const a = course('FT5040', [lesson('Lecture', '1', 'Monday', '0900', '1000')]);
    const b = course('FT5041', [lesson('Lecture', '1', 'Tuesday', '0900', '1000')]);
    const c = course('FT5042', [lesson('Lecture', '1', 'Wednesday', '0900', '1000')]);
    const everywhere = course('FT5043', [
      lesson('Lecture', '1', 'Monday', '0900', '1000'),
      lesson('Lecture', '1', 'Tuesday', '0900', '1000'),
      lesson('Lecture', '1', 'Wednesday', '0900', '1000'),
    ]);
    expect(fit(base([a, b, c]), everywhere).text).toBe(
      'Clashes with FT5040 on Mon (every week); FT5041 on Tue (every week); and 1 more',
    );
  });

  it('flags an exam overlap when the classes fit', () => {
    const exam = { examDate: '2027-04-27T09:00:00.000Z', examDuration: 120 };
    const a = course('FT5050', [lesson('Lecture', '1', 'Monday', '0900', '1000')], exam);
    const b = course('FT5051', [lesson('Lecture', '1', 'Tuesday', '0900', '1000')], exam);
    const f = fit(base([a]), b);
    expect(f.kind).toBe('exam-clash');
    expect(f.text).toBe('Classes fit, but the exam overlaps FT5050 (Tue 27 Apr 2027, 1700)');
    expect(f.examClashes).toHaveLength(1);
  });

  it('says so in the line itself when an exam length was assumed', () => {
    const a = course('FT5052', [lesson('Lecture', '1', 'Monday', '0900', '1000')], {
      examDate: '2027-04-27T05:00:00.000Z',
      examDuration: null,
    });
    const b = course('FT5053', [lesson('Lecture', '1', 'Tuesday', '0900', '1000')], {
      examDate: '2027-04-27T06:00:00.000Z',
      examDuration: 120,
    });
    const f = fit(base([a]), b);
    expect(f.kind).toBe('exam-clash');
    expect(f.examClashes[0].assumedDuration).toBe(true);
    expect(f.text).toBe('Classes fit, but the exam overlaps FT5052 (Tue 27 Apr 2027, 1300, two hours assumed)');
  });

  it('says a course has no timetable on NUSMods without predicting one', () => {
    const empty = course('FT5054', []);
    expect(fit(base([]), empty)).toMatchObject({ kind: 'no-timetable', text: 'No timetable on NUSMods' });
  });

  it('judges a candidate by the clashes it adds when the plan already clashes', () => {
    const alsoThursday = course('FT5060', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
    const broken = base([thursday, alsoThursday]);
    const free = course('FT5061', [lesson('Lecture', '1', 'Monday', '0900', '1000')]);
    const third = course('FT5062', [lesson('Lecture', '1', 'Thursday', '1900', '2000')]);
    expect(fit(broken, free)).toMatchObject({ kind: 'fits', text: 'Adds no new clash' });
    expect(fit(broken, third).kind).toBe('clash');
  });

  it('does not say "Classes fit" for an exam overlap on a plan that already clashes', () => {
    const exam = { examDate: '2027-04-27T09:00:00.000Z', examDuration: 120 };
    const alsoThursday = course('FT5063', [lesson('Lecture', '1', 'Thursday', '1830', '2030')], exam);
    const broken = base([thursday, alsoThursday]);
    const free = course('FT5064', [lesson('Lecture', '1', 'Monday', '0900', '1000')], exam);
    const f = fit(broken, free);
    expect(f.kind).toBe('exam-clash');
    expect(f.text).toBe('Adds no new clash, but the exam overlaps FT5063 (Tue 27 Apr 2027, 1700)');
  });

  it('names a course once when the candidate meets two of its lessons', () => {
    const twice = course('FT5070', [
      lesson('Lecture', '1', 'Monday', '1830', '2030'),
      lesson('Tutorial', '1', 'Monday', '2030', '2130', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
      lesson('Laboratory', '1', 'Wednesday', '1000', '1100', [2, 4]),
    ]);
    const long = course('FT5071', [
      lesson('Lecture', '1', 'Monday', '1900', '2100'),
      lesson('Laboratory', '1', 'Wednesday', '1000', '1100'),
    ]);
    expect(fit(base([twice]), long).text).toBe('Clashes with FT5070 on Mon (every week) and Wed (weeks 2, 4)');
    const shortEvening = course('FT5072', [lesson('Lecture', '1', 'Monday', '2000', '2100', [1, 2, 3])]);
    // Lecture in weeks 1 to 3, tutorial in week 3: one entry, the weeks merged.
    expect(fit(base([twice]), shortEvening).text).toBe('Clashes with FT5070 on Mon (weeks 1 to 3)');
  });
});

describe('two codes for one class', () => {
  const undergraduate = {
    ...course('FT4246', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]),
    aliases: ['FT5446'],
  };
  const graduate = { ...course('FT5446', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), aliases: [] };
  const aliasesOf = (code: string) => [undergraduate, graduate].find((c) => c.code === code)?.aliases ?? [];

  it('says NUSMods lists it as another code, not an ordinary clash, whichever side lists the alias', () => {
    expect(fit(base([undergraduate]), graduate)).toMatchObject({
      kind: 'clash',
      text: 'NUSMods lists it as another code for FT4246',
      sameClass: ['FT4246'],
    });
    expect(fit(base([graduate]), undergraduate).text).toBe('NUSMods lists it as another code for FT5446');
  });

  it('keeps a real clash with another course beside the same-class sentence', () => {
    const plan = base([undergraduate, course('FT5001', [lesson('Lecture', '1', 'Thursday', '1900', '2000')])]);
    expect(fit(plan, graduate).text).toBe(
      'NUSMods lists it as another code for FT4246. Clashes with FT5001 on Thu (every week)',
    );
  });

  it('adds the sentence to any other answer', () => {
    const monday = {
      ...graduate,
      offerings: [{ ...graduate.offerings[0], lessons: [lesson('Lecture', '1', 'Monday', '0900', '1000')] }],
    };
    expect(fit(base([undergraduate]), monday).text).toBe(
      'No clash with your plan. NUSMods lists it as another code for FT4246',
    );
    expect(fit(base([undergraduate]), graduate).sameClass).toEqual(['FT4246']);
    expect(fit(base([undergraduate, graduate]), graduate)).toMatchObject({ kind: 'in-plan', sameClass: ['FT4246'] });
  });

  it('describeConflict says so when it is told the aliases', () => {
    const res = check(base([undergraduate, graduate]));
    expect(res.conflicts).toHaveLength(1);
    const plain = describeConflict(res.conflicts[0]);
    expect(plain).not.toMatch(/another code/);
    expect(describeConflict(res.conflicts[0], aliasesOf)).toBe(
      `${plain}. NUSMods lists FT5446 as another code for FT4246`,
    );
    expect(describeConflict(res.conflicts[0], () => [])).toBe(plain);
  });
});
