import { answered, maxPoints, NO_ANSWERS, POINTS, rank, score } from '../lib/quiz';
import type { Answers } from '../lib/quiz';
import type { Card, Topic } from '../lib/cards';
import type { Day } from '../lib/types';
import { course, lesson } from './fixtures';

const card = (code: string, over: Partial<Card> = {}): Card => ({
  code,
  topics: ['machine-learning'],
  ...over,
});

const ask = (over: Partial<Answers>): Answers => ({ ...NO_ANSWERS, ...over });

const evening = course('QQ5001', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
const daytime = course('QQ5002', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {
  examDate: '2027-04-27T09:00:00.000Z',
  examDuration: 120,
});

describe('score', () => {
  it('gives nothing and no reasons when no question is answered', () => {
    expect(score(evening, card('QQ5001'), NO_ANSWERS, 2)).toEqual({ code: 'QQ5001', points: 0, reasons: [] });
    expect(answered(NO_ANSWERS)).toBe(false);
  });

  it('gives more for the main topic than for a secondary one', () => {
    const c = card('QQ5001', { topics: ['nlp-llm', 'deep-learning'] });
    const main = score(evening, c, ask({ topics: ['nlp-llm'] }), 2);
    const other = score(evening, c, ask({ topics: ['deep-learning'] }), 2);
    expect(main.points).toBe(POINTS.mainTopic);
    expect(other.points).toBe(POINTS.otherTopic);
    expect(main.reasons[0]).toMatchObject({ kind: 'matched', text: 'Language models and NLP (main topic)' });
  });

  it('records a miss when no topic matches', () => {
    const r = score(evening, card('QQ5001'), ask({ topics: ['security'] }), 2);
    expect(r.points).toBe(0);
    expect(r.reasons).toEqual([{ kind: 'missed', points: 0, text: 'None of your topics' }]);
  });

  it('judges lecture time from the timetable', () => {
    expect(score(evening, undefined, ask({ time: 'evening' }), 2).points).toBe(POINTS.time);
    expect(score(daytime, undefined, ask({ time: 'evening' }), 2).reasons[0].kind).toBe('missed');
    expect(score(daytime, undefined, ask({ time: 'daytime' }), 2).points).toBe(POINTS.time);
  });

  it('judges time from the lecture, not from a tutorial', () => {
    const mixed = course('QQ5003', [
      lesson('Lecture', '1', 'Friday', '1830', '2030'),
      lesson('Tutorial', '1', 'Tuesday', '1000', '1100'),
    ]);
    expect(score(mixed, undefined, ask({ time: 'daytime' }), 2).reasons[0]).toEqual({
      kind: 'missed',
      points: 0,
      text: 'Every lecture starts at 1800 or later',
    });
    expect(score(mixed, undefined, ask({ time: 'evening' }), 2).reasons[0].text).toBe('Has an evening lecture');
  });

  it('calls the lessons classes when the course has no lecture', () => {
    const labOnly = course('QQ5005', [lesson('Laboratory', '1', 'Monday', '1000', '1200')]);
    expect(score(labOnly, undefined, ask({ time: 'evening' }), 2).reasons[0].text).toBe(
      'Every class starts before 1800',
    );
    expect(score(labOnly, undefined, ask({ time: 'daytime' }), 2).reasons[0].text).toBe('Has a daytime class');
  });

  it('counts every compulsory lesson toward a free day, including the only tutorial', () => {
    const mixed = course('QQ5003', [
      lesson('Lecture', '1', 'Friday', '1830', '2030'),
      lesson('Tutorial', '1', 'Tuesday', '1000', '1100'),
    ]);
    expect(score(mixed, undefined, ask({ freeDays: ['Tuesday'] }), 2).reasons[0]).toEqual({
      kind: 'missed',
      points: 0,
      text: 'Needs a class on Tue',
    });
    expect(score(mixed, undefined, ask({ freeDays: ['Friday'] }), 2).reasons[0].text).toBe('Needs a class on Fri');
    expect(score(mixed, undefined, ask({ freeDays: ['Monday', 'Wednesday'] }), 2).points).toBe(POINTS.freeDay);
    // Each of Tue and Fri is unavoidable on its own, so the course needs both, not one of them.
    expect(score(mixed, undefined, ask({ freeDays: ['Friday', 'Tuesday', 'Monday'] }), 2).reasons[0].text).toBe(
      'Needs a class on Tue and Fri',
    );
  });

  it('says a lecture that starts in the day but runs into the evening starts before 1800', () => {
    const lateAfternoon = course('QQ5010', [lesson('Lecture', '1', 'Monday', '1600', '1900')]);
    expect(score(lateAfternoon, undefined, ask({ time: 'evening' }), 2).reasons[0]).toEqual({
      kind: 'missed',
      points: 0,
      text: 'Every lecture starts before 1800',
    });
  });

  it('keeps a day free when another class of the same lesson avoids it', () => {
    // Two lecture groups: the student attends one of them.
    const twoGroups = course('QQ5006', [
      lesson('Lecture', '1', 'Monday', '1000', '1200'),
      lesson('Lecture', '2', 'Thursday', '1830', '2030'),
      lesson('Tutorial', '1', 'Monday', '1400', '1500'),
      lesson('Tutorial', '2', 'Wednesday', '1400', '1500'),
    ]);
    expect(score(twoGroups, undefined, ask({ freeDays: ['Monday'] }), 2).points).toBe(POINTS.freeDay);
    expect(score(twoGroups, undefined, ask({ freeDays: ['Thursday'] }), 2).points).toBe(POINTS.freeDay);
    // Each day alone can be avoided, but the lecture must fall on one of them.
    expect(score(twoGroups, undefined, ask({ freeDays: ['Monday', 'Thursday'] }), 2).reasons[0]).toEqual({
      kind: 'missed',
      points: 0,
      text: 'Needs a class on Mon or Thu',
    });
    // A ticked day the course has no class on is not named as one it needs.
    expect(
      score(twoGroups, undefined, ask({ freeDays: ['Friday', 'Monday', 'Thursday', 'Saturday'] }), 2).reasons[0].text,
    ).toBe('Needs a class on Mon or Thu');
  });

  it('does not judge the exam of a course that is not offered', () => {
    const sem1Only = course('QQ5007', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1);
    expect(score(sem1Only, undefined, ask({ exam: 'none' }), 2)).toEqual({
      code: 'QQ5007',
      points: 0,
      reasons: [{ kind: 'unknown', points: 0, text: 'Not offered this semester' }],
    });
  });

  it('never scores above maxPoints, however many topics match or repeat', () => {
    const c = card('QQ5001', { topics: ['machine-learning', 'cloud', 'networks', 'databases', 'security'] });
    const many = ask({ topics: ['security', 'databases', 'networks', 'cloud', 'machine-learning'] });
    const r = score(evening, c, many, 2);
    expect(r.points).toBe(POINTS.mainTopic + 2 * POINTS.otherTopic);
    expect(r.points).toBe(maxPoints(many));
    // Every match is listed; the two past the cap carry no points and say why.
    expect(r.reasons).toHaveLength(5);
    expect(r.reasons.slice(3)).toEqual([
      { kind: 'matched', points: 0, text: 'Databases (no points: only 2 further topics score)' },
      { kind: 'matched', points: 0, text: 'Security (no points: only 2 further topics score)' },
    ]);

    const repeated = ask({ topics: ['cloud', 'cloud', 'cloud'] });
    const twice = score(evening, card('QQ5001', { topics: ['machine-learning', 'cloud', 'cloud'] }), repeated, 2);
    expect(maxPoints(repeated)).toBe(POINTS.mainTopic);
    expect(twice.points).toBeLessThanOrEqual(maxPoints(repeated));
  });

  it('says so when there is no timetable to judge', () => {
    const none = course('QQ5004', []);
    expect(score(none, undefined, ask({ time: 'evening', freeDays: ['Monday'] }), 2).reasons).toEqual([
      { kind: 'unknown', points: 0, text: 'No timetable on NUSMods' },
      { kind: 'unknown', points: 0, text: 'No timetable on NUSMods' },
    ]);
  });

  it('gives no exam points to a course with no timetable, whose empty exam field is missing data', () => {
    const none = course('QQ5004', []);
    expect(score(none, undefined, ask({ exam: 'none' }), 2)).toEqual({
      code: 'QQ5004',
      points: 0,
      reasons: [{ kind: 'unknown', points: 0, text: 'No timetable or exam on NUSMods' }],
    });
    // An exam listed without a timetable is still a listed exam, not "no exam on NUSMods".
    const examOnly = course('QQ5011', [], { examDate: '2027-04-27T09:00:00.000Z', examDuration: 120 });
    expect(score(examOnly, undefined, ask({ exam: 'none' }), 2).reasons).toEqual([
      { kind: 'missed', points: 0, text: 'NUSMods lists a final exam' },
    ]);
  });

  it('judges the exam preference from NUSMods', () => {
    expect(score(evening, undefined, ask({ exam: 'none' }), 2).points).toBe(POINTS.exam);
    expect(score(daytime, undefined, ask({ exam: 'none' }), 2).reasons[0]).toMatchObject({
      kind: 'missed',
      text: 'NUSMods lists a final exam',
    });
  });

  it('reads topics from the course own card only, not from another code for the same class', () => {
    const graduate = { ...course('QQ5009', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), aliases: ['QQ4009'] };
    const cards = new Map([
      ['QQ5009', card('QQ5009', { topics: ['cloud'] })],
      ['QQ4009', card('QQ4009', { topics: ['security'] })],
    ]);
    const [ranked] = rank([graduate], cards, ask({ topics: ['security'] }), 2);
    expect(ranked).toEqual({
      code: 'QQ5009',
      points: 0,
      reasons: [{ kind: 'missed', points: 0, text: 'None of your topics' }],
    });
  });

  it('adds up to the sum of its reasons', () => {
    const c = card('QQ5001', { topics: ['machine-learning', 'cloud'] });
    const r = score(evening, c, ask({ topics: ['cloud', 'machine-learning'], time: 'evening', exam: 'none' }), 2);
    expect(r.points).toBe(r.reasons.reduce((s, x) => s + x.points, 0));
    expect(r.points).toBe(POINTS.mainTopic + POINTS.otherTopic + POINTS.time + POINTS.exam);
  });

  it('judges nothing from reviews: every reason comes from the topic tags or from NUSMods', () => {
    const all = ask({ topics: ['machine-learning'], time: 'evening', exam: 'none', freeDays: ['Monday'] });
    for (const c of [evening, daytime, course('QQ5004', [])]) {
      for (const r of score(c, card(c.code), all, 2).reasons) expect(r.text).not.toMatch(/review/i);
    }
  });
});

describe('rank', () => {
  const cards = new Map([
    ['QQ5001', card('QQ5001', { topics: ['security'] })],
    ['QQ5002', card('QQ5002', { topics: ['machine-learning'] })],
  ]);

  it('orders by points, then by course code', () => {
    const sem1Only = course('QQ5000', [], {}, 1);
    const ranked = rank([evening, daytime, sem1Only], cards, ask({ topics: ['machine-learning'] }), 2);
    expect(ranked.map((r) => r.code)).toEqual(['QQ5002', 'QQ5001']);
    const tie = rank([daytime, evening], cards, NO_ANSWERS, 2);
    expect(tie.map((r) => r.code)).toEqual(['QQ5001', 'QQ5002']);
  });

  it('can leave out level-4000 courses', () => {
    const level4000 = { ...evening, code: 'QQ4001', level: 4000 as const };
    expect(rank([level4000, daytime], cards, ask({ level5000Only: true }), 2).map((r) => r.code)).toEqual(['QQ5002']);
  });
});

describe('maxPoints', () => {
  it('is zero with no answers and counts one main topic plus up to two others', () => {
    expect(maxPoints(NO_ANSWERS)).toBe(0);
    expect(maxPoints(ask({ topics: ['security'] }))).toBe(POINTS.mainTopic);
    expect(maxPoints(ask({ topics: ['security', 'cloud', 'networks', 'databases'] }))).toBe(
      POINTS.mainTopic + 2 * POINTS.otherTopic,
    );
  });

  it('adds each answered question once', () => {
    expect(maxPoints(ask({ time: 'evening', exam: 'none', freeDays: ['Friday', 'Monday'] }))).toBe(
      POINTS.time + POINTS.exam + POINTS.freeDay,
    );
  });

  it('scores only the questions the quiz asks: topics, lecture time, final exam and free days', () => {
    expect(Object.keys(POINTS)).toEqual(['mainTopic', 'otherTopic', 'time', 'exam', 'freeDay']);
    expect(Object.keys(NO_ANSWERS)).toEqual(['topics', 'time', 'exam', 'freeDays', 'level5000Only']);
  });

  it('is never exceeded by any course, and is reached by a course that matches every answer', () => {
    const tags: Topic[] = ['machine-learning', 'cloud', 'networks', 'security'];
    const fitsAll = course('QQ5010', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]);
    const courses = [
      fitsAll,
      daytime,
      course('QQ5004', []),
      course('QQ5007', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1),
      course('QQ5011', [
        lesson('Lecture', '1', 'Monday', '1000', '1200'),
        lesson('Lecture', '2', 'Monday', '1900', '2100'),
      ]),
    ];
    const cardsOf = [card('QQ5010', { topics: tags }), undefined, card('QQ5004', { topics: ['cloud', 'cloud'] })];
    const topicChoices: Topic[][] = [[], ['machine-learning'], ['cloud', 'security'], tags, ['quantum']];
    const dayChoices: Day[][] = [[], ['Monday'], ['Monday', 'Thursday'], ['Friday', 'Saturday']];
    let checked = 0;
    for (const topics of topicChoices) {
      for (const time of ['evening', 'daytime', 'any'] as const) {
        for (const exam of ['none', 'any'] as const) {
          for (const freeDays of dayChoices) {
            const answers = ask({ topics, time, exam, freeDays });
            const most = maxPoints(answers);
            for (const c of courses) {
              for (const k of cardsOf) {
                const { points } = score(c, k, answers, 2);
                expect(points, `${c.code} ${JSON.stringify(answers)}`).toBeLessThanOrEqual(most);
                checked += 1;
              }
            }
            // QQ5010 meets on Thursday evening only and has no exam. Its main topic is machine learning.
            const mainTicked = topics.length === 0 || topics.includes(tags[0]);
            if (time !== 'daytime' && !freeDays.includes('Thursday') && mainTicked && !topics.includes('quantum')) {
              expect(score(fitsAll, cardsOf[0], answers, 2).points, JSON.stringify(answers)).toBe(most);
            }
          }
        }
      }
    }
    expect(checked).toBe(5 * 3 * 2 * 4 * courses.length * cardsOf.length);
  });
});
