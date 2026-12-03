import { TOPICS } from '../lib/cards';
import type { Card } from '../lib/cards';
import { check } from '../lib/clash';
import type { CheckResult } from '../lib/clash';
import { MAX_OTHER_TOPICS, NO_ANSWERS, POINTS } from '../lib/quiz';
import type { Answers, Reason } from '../lib/quiz';
import {
  isUntouched,
  loadAnswers,
  parseAnswers,
  QUIZ_DAYS,
  saveAnswers,
  serializeAnswers,
  STORAGE_KEY,
  toggled,
  TOPIC_KEYS,
} from '../views/quiz/answers';
import { pointsRows, SOURCE_TEXT } from '../views/quiz/pointsRows';
import { groupReasons, listText, offeredTopics, planNotes, pointsText } from '../views/quiz/reasons';

const FULL: Answers = {
  topics: ['machine-learning', 'security'],
  time: 'evening',
  exam: 'none',
  freeDays: ['Monday', 'Saturday'],
  level5000Only: true,
};

const card = (code: string, over: Partial<Card> = {}): Card => ({ code, topics: [], ...over });

/**
 * A sessionStorage that refuses. It is put in place of the real one, because
 * a spy on Storage.prototype does not reach the storage object of every
 * runtime the tests run on (under Node 26 it silently blocked nothing).
 */
function refusingStorage(refuse: 'everything' | 'writes'): Storage {
  const items = new Map<string, string>();
  const boom = (): never => {
    throw new Error('blocked');
  };
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: refuse === 'everything' ? boom : (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: refuse === 'everything' ? boom : (key) => void items.delete(key),
    setItem: boom,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe('parseAnswers', () => {
  it('reads back what serializeAnswers wrote', () => {
    expect(parseAnswers(serializeAnswers(FULL))).toEqual(FULL);
    expect(parseAnswers(serializeAnswers(NO_ANSWERS))).toEqual(NO_ANSWERS);
  });

  it('gives NO_ANSWERS for nothing, for text that is not JSON and for JSON of the wrong shape', () => {
    for (const raw of [null, undefined, '', 'not json', '{', 'null', '[]', '"evening"', '42', '{}']) {
      expect(parseAnswers(raw)).toBe(NO_ANSWERS);
    }
  });

  it('drops the whole record when one field is unexpected', () => {
    const broken: Record<string, unknown>[] = [
      { ...FULL, time: 'night' },
      { ...FULL, exam: true },
      { ...FULL, level5000Only: 'yes' },
      { ...FULL, topics: 'machine-learning' },
      { ...FULL, topics: ['machine-learning', 'astrology'] },
      { ...FULL, topics: ['security', 'security'] },
      { ...FULL, topics: ['toString'] },
      { ...FULL, freeDays: ['Sunday'] },
      { ...FULL, freeDays: ['Monday', 'Monday'] },
      { ...FULL, freeDays: [1] },
      { ...FULL, extra: 1 },
    ];
    for (const record of broken) expect(parseAnswers(JSON.stringify(record))).toBe(NO_ANSWERS);

    const missing: Record<string, unknown> = { ...FULL };
    delete missing.exam;
    expect(parseAnswers(JSON.stringify(missing))).toBe(NO_ANSWERS);
  });

  it('drops a record kept by the earlier quiz, which also asked about workload, team project and coding or theory', () => {
    const earlier = { ...FULL, workload: 'light', teamProject: 'no', lean: 'theory' };
    expect(parseAnswers(JSON.stringify(earlier))).toBe(NO_ANSWERS);
    expect(parseAnswers(JSON.stringify({ ...FULL, workload: 'any' }))).toBe(NO_ANSWERS);
    expect(serializeAnswers(FULL)).not.toMatch(/workload|teamProject|lean/);
  });

  it('puts topics and days back in their display order', () => {
    const shuffled = { ...FULL, topics: ['security', 'machine-learning'], freeDays: ['Saturday', 'Monday'] };
    expect(parseAnswers(JSON.stringify(shuffled))).toEqual(FULL);
  });

  it('treats a stored topic that the form does not offer as unexpected', () => {
    expect(parseAnswers(serializeAnswers(FULL), ['machine-learning'])).toBe(NO_ANSWERS);
    expect(parseAnswers(serializeAnswers(FULL), ['security', 'machine-learning'])).toEqual(FULL);
  });

  it('offers Monday to Saturday and every topic by default', () => {
    expect(QUIZ_DAYS).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    expect(TOPIC_KEYS).toEqual(Object.keys(TOPICS));
  });
});

describe('loadAnswers and saveAnswers', () => {
  it('keeps answers under the key mcp-quiz and removes the key when nothing is answered', () => {
    expect(STORAGE_KEY).toBe('mcp-quiz');
    saveAnswers(FULL);
    expect(window.sessionStorage.getItem('mcp-quiz')).toBe(serializeAnswers(FULL));
    expect(loadAnswers()).toEqual(FULL);
    saveAnswers(NO_ANSWERS);
    expect(window.sessionStorage.getItem('mcp-quiz')).toBeNull();
    expect(loadAnswers()).toBe(NO_ANSWERS);
  });

  it('falls back to NO_ANSWERS on a damaged record', () => {
    window.sessionStorage.setItem('mcp-quiz', '{"topics":["machine-learning"]');
    expect(loadAnswers()).toBe(NO_ANSWERS);
  });

  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('sessionStorage', refusingStorage('everything'));
    // The stand-in really refuses: without this the test would pass on a storage that works.
    expect(() => window.sessionStorage.getItem('mcp-quiz')).toThrow();
    expect(() => window.sessionStorage.setItem('mcp-quiz', 'x')).toThrow();
    expect(loadAnswers()).toBe(NO_ANSWERS);
    expect(() => saveAnswers(FULL)).not.toThrow();
    expect(() => saveAnswers(NO_ANSWERS)).not.toThrow();
  });

  it('does not throw when reading the storage object itself is refused', () => {
    const real = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get: () => {
        throw new Error('denied');
      },
    });
    try {
      expect(() => window.sessionStorage).toThrow();
      expect(loadAnswers()).toBe(NO_ANSWERS);
      expect(saveAnswers(FULL)).toBe(false);
    } finally {
      if (real) Object.defineProperty(window, 'sessionStorage', real);
      else Reflect.deleteProperty(window, 'sessionStorage');
    }
    expect(saveAnswers(NO_ANSWERS)).toBe(true);
  });

  it('reports whether the answers were kept, so the page can say when they were not', () => {
    expect(saveAnswers(FULL)).toBe(true);
    expect(saveAnswers(NO_ANSWERS)).toBe(true);

    vi.stubGlobal('sessionStorage', refusingStorage('writes'));
    expect(saveAnswers(FULL)).toBe(false);
    expect(window.sessionStorage.getItem('mcp-quiz')).toBeNull();
    // Removing still works there, so an untouched quiz has nothing to report.
    expect(saveAnswers(NO_ANSWERS)).toBe(true);

    vi.stubGlobal('sessionStorage', refusingStorage('everything'));
    expect(saveAnswers(FULL)).toBe(false);
    expect(saveAnswers(NO_ANSWERS)).toBe(false);
  });

  it('counts the filter as an answer worth keeping', () => {
    expect(isUntouched(NO_ANSWERS)).toBe(true);
    expect(isUntouched({ ...NO_ANSWERS, level5000Only: true })).toBe(false);
    expect(isUntouched({ ...NO_ANSWERS, freeDays: ['Friday'] })).toBe(false);
  });
});

describe('toggled', () => {
  it('adds, removes and keeps the given order', () => {
    expect(toggled(['Friday'], 'Monday', QUIZ_DAYS)).toEqual(['Monday', 'Friday']);
    expect(toggled(['Monday', 'Friday'], 'Monday', QUIZ_DAYS)).toEqual(['Friday']);
    expect(toggled([], 'Saturday', QUIZ_DAYS)).toEqual(['Saturday']);
  });
});

describe('groupReasons', () => {
  const reasons: Reason[] = [
    { kind: 'matched', points: 3, text: 'Deep learning (main topic)' },
    { kind: 'unknown', points: 0, text: 'No timetable on NUSMods' },
    { kind: 'missed', points: 0, text: 'NUSMods lists a final exam' },
    { kind: 'matched', points: 2, text: 'Machine learning' },
    { kind: 'unknown', points: 0, text: 'No timetable on NUSMods' },
  ];

  it('splits the reasons into matched, missed and no data, in the order given', () => {
    const groups = groupReasons(reasons);
    expect(groups.matched.map((r) => [r.points, r.text])).toEqual([
      [3, 'Deep learning (main topic)'],
      [2, 'Machine learning'],
    ]);
    expect(groups.missed).toEqual(['NUSMods lists a final exam']);
  });

  it('shows a repeated sentence without points once', () => {
    expect(groupReasons(reasons).unknown).toEqual(['No timetable on NUSMods']);
  });

  it('keeps every matched reason, so the points on screen still add up', () => {
    const twice: Reason[] = [
      { kind: 'matched', points: 2, text: 'Same words' },
      { kind: 'matched', points: 2, text: 'Same words' },
    ];
    expect(groupReasons(twice).matched).toHaveLength(2);
    expect(groupReasons([])).toEqual({ matched: [], missed: [], unknown: [] });
  });
});

describe('small wording helpers', () => {
  it('writes points in words, singular for one', () => {
    expect(pointsText(0)).toBe('0 points');
    expect(pointsText(1)).toBe('1 point');
    expect(pointsText(7)).toBe('7 points');
  });

  it('joins a list with commas and "and"', () => {
    expect(listText([])).toBe('');
    expect(listText(['A'])).toBe('A');
    expect(listText(['A', 'B'])).toBe('A and B');
    expect(listText(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

describe('offeredTopics', () => {
  const cards = [
    card('QQ5001', { topics: ['security', 'cloud'] }),
    card('QQ5002', { topics: ['machine-learning'] }),
    card('QQ5003', { topics: ['quantum'] }),
  ];

  it('lists only topics a card uses, in the order TOPICS declares them', () => {
    expect(offeredTopics(cards)).toEqual(['machine-learning', 'cloud', 'security', 'quantum']);
    expect(offeredTopics([])).toEqual([]);
  });

  it('can be limited to the cards of some courses', () => {
    expect(offeredTopics(cards, new Set(['QQ5001', 'QQ5002']))).toEqual(['machine-learning', 'cloud', 'security']);
  });
});

describe('planNotes', () => {
  const clean: CheckResult = check({ semester: 2, courses: [] });

  it('says nothing about a plan with nothing odd in it', () => {
    expect(clean.fits).toBe(true);
    expect(planNotes(clean, [], 2)).toEqual([]);
  });

  it('has a sentence for each odd state of a plan', () => {
    const odd: CheckResult = {
      ...clean,
      fits: false,
      notOffered: ['QQ5001'],
      noTimetable: ['QQ5002', 'QQ5003'],
      unknownPins: ['QQ5004|Lecture'],
      approximate: true,
      searchComplete: false,
    };
    const notes = planNotes(odd, ['ZZ9999'], 2);
    expect(notes).toHaveLength(7);
    expect(notes[0]).toBe("Your plan holds ZZ9999, which is not in this site's snapshot. The fit lines leave it out.");
    expect(notes[1]).toBe(
      'NUSMods lists no Semester 2 class for QQ5001 in your plan, so the fit lines cannot check against it.',
    );
    expect(notes[2]).toBe(
      'QQ5002 and QQ5003 in your plan have no timetable on NUSMods, so the fit lines cannot check against them.',
    );
    expect(notes[3]).toBe(
      'A class you pinned is not on NUSMods for Semester 2 (QQ5004 Lecture). The fit lines treat every class of that lesson as open.',
    );
    expect(notes[4]).toContain('assumed to meet every week');
    expect(notes[5]).toContain('safety limit');
    expect(notes[6]).toContain('Your plan already has a clash');
  });

  it('uses the plural for several codes and several pins', () => {
    const odd: CheckResult = { ...clean, unknownPins: ['QQ5004|Lecture', 'QQ5005|Tutorial'] };
    const notes = planNotes(odd, ['ZZ9998', 'ZZ9999'], 2);
    expect(notes[0]).toBe(
      "Your plan holds ZZ9998 and ZZ9999, which are not in this site's snapshot. The fit lines leave them out.",
    );
    expect(notes[1]).toContain('Classes you pinned are not on NUSMods');
    expect(notes[1]).toContain('(QQ5004 Lecture and QQ5005 Tutorial)');
  });
});

describe('pointsRows', () => {
  const rows = pointsRows();

  it('has one row for every entry in POINTS, with the number taken from POINTS', () => {
    expect(rows.map((r) => r.key)).toEqual(Object.keys(POINTS));
    for (const row of rows) expect(row.points).toBe(POINTS[row.key]);
  });

  it('marks only the further-topic points as earned more than once, and states the cap', () => {
    expect(rows.filter((r) => r.each).map((r) => r.key)).toEqual(['otherTopic']);
    expect(rows.find((r) => r.key === 'otherTopic')?.earns).toContain(`at most ${MAX_OTHER_TOPICS} of them`);
  });

  it('names where each kind of answer gets its data', () => {
    const source = (key: string) => rows.find((r) => r.key === key)?.source;
    expect(source('time')).toBe(SOURCE_TEXT.timetable);
    expect(source('freeDay')).toBe(SOURCE_TEXT.timetable);
    expect(source('exam')).toBe(SOURCE_TEXT.exam);
    for (const key of ['mainTopic', 'otherTopic']) expect(source(key)).toBe(SOURCE_TEXT.tags);
    for (const row of rows) expect(row.earns.length).toBeGreaterThan(0);
  });

  it('takes no answer from reviews', () => {
    expect(Object.keys(SOURCE_TEXT)).toEqual(['tags', 'timetable', 'exam']);
    for (const row of rows) expect(`${row.question} ${row.earns} ${row.source}`).not.toMatch(/review/i);
  });
});
