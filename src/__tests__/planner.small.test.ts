import { HOLIDAYS } from '../lib/calendar';
import type { Fit } from '../lib/fit';
import { EMPTY_DRAFT, draftWeeks, droppedWeeks, tidyWeeks, validateBlock } from '../views/planner/blocks';
import { isRepeatClick } from '../views/planner/clicks';
import { countKind, fitNotes, otherCourses } from '../views/planner/fitRows';
import type { FitRow } from '../views/planner/fitRows';
import { saveText, storageWorks } from '../state/storage';
import { forget, recall, rememberFit, rememberRankTaken, rememberWeek } from '../views/planner/viewMemory';
import { holidayTag } from '../views/planner/weekLayout';
import { course } from './fixtures';

/** Small pure helpers added when the Planner was reviewed. */

describe('tidyWeeks', () => {
  it('reads spaces, the word "to" and long dashes as a plain range', () => {
    expect(tidyWeeks('1 - 6, 8')).toBe('1-6,8');
    expect(tidyWeeks('1 to 6')).toBe('1-6');
    expect(tidyWeeks('1 TO 6 8')).toBe('1-6,8');
    // The long dashes a phone keyboard types, built from their code points so this file holds none.
    const shortDash = String.fromCharCode(0x2013);
    const longDash = String.fromCharCode(0x2014);
    expect(tidyWeeks(`3${shortDash}5`)).toBe('3-5');
    expect(tidyWeeks(`3 ${longDash} 5; 9`)).toBe('3-5,9');
  });

  it('leaves a list that is already tidy alone', () => {
    expect(tidyWeeks('1-6,8')).toBe('1-6,8');
  });

  it('lets a block form entry with spaces through, and still rejects one that names no week', () => {
    expect(draftWeeks({ weeksChoice: 'custom', customWeeks: '1 - 3' })).toEqual([1, 2, 3]);
    expect(draftWeeks({ weeksChoice: 'custom', customWeeks: '2 to 4, 13' })).toEqual([2, 3, 4, 13]);
    expect(draftWeeks({ weeksChoice: 'custom', customWeeks: '1 2 3' })).toEqual([1, 2, 3]);
    for (const customWeeks of ['', '-1', 'to', '6 - 1', '14 to 20', 'week']) {
      expect(validateBlock({ ...EMPTY_DRAFT, weeksChoice: 'custom', customWeeks }, [])).toMatchObject({
        ok: false,
        field: 'weeks',
      });
    }
  });
});

describe('droppedWeeks', () => {
  it('names what a typed list holds outside teaching weeks 1 to 13', () => {
    expect(droppedWeeks('0-14')).toEqual(['0', '14']);
    expect(droppedWeeks('12-15, 2')).toEqual(['14-15']);
    expect(droppedWeeks('1-6, x, 6-1, 20')).toEqual(['x', '6-1', '20']);
  });

  it('names nothing when every part is a teaching week', () => {
    expect(droppedWeeks('1 - 6, 8')).toEqual([]);
    expect(droppedWeeks('2 to 4, 13')).toEqual([]);
    expect(droppedWeeks('')).toEqual([]);
  });

  it('reaches the block check, which keeps the teaching weeks and reports the rest', () => {
    const checked = validateBlock({ ...EMPTY_DRAFT, weeksChoice: 'custom', customWeeks: '0-14' }, []);
    expect(checked).toMatchObject({ ok: true, dropped: ['0', '14'] });
    expect(checked.ok && checked.block.weeks).toHaveLength(13);
    expect(validateBlock({ ...EMPTY_DRAFT, weeksChoice: 'all', customWeeks: '0-14' }, [])).toMatchObject({
      ok: true,
      dropped: [],
    });
  });
});

describe('fitNotes', () => {
  const fits: Fit = {
    kind: 'fits',
    text: 'No clash with your plan',
    conflicts: [],
    examClashes: [],
    approximate: false,
    complete: true,
    sameClass: [],
  };

  it('gives the answer from fitOf as it is', () => {
    expect(fitNotes(fits, false)).toBe('No clash with your plan');
    expect(fitNotes({ ...fits, kind: 'clash', text: 'Clashes with CS5242 on Thu (every week)' }, false)).toBe(
      'Clashes with CS5242 on Thu (every week)',
    );
  });

  it('drops the repeated "fits" line for an empty plan and keeps the exceptions', () => {
    expect(fitNotes(fits, true)).toBe('');
    expect(fitNotes({ ...fits, kind: 'no-timetable', text: 'No timetable on NUSMods' }, true)).toBe(
      'No timetable on NUSMods',
    );
  });

  it('adds the limits of the answer as whole sentences', () => {
    expect(fitNotes({ ...fits, approximate: true }, false)).toBe(
      'No clash with your plan. A lesson with no week list was assumed to meet every week.',
    );
    expect(fitNotes({ ...fits, complete: false }, false)).toBe(
      'No clash with your plan. The search stopped early, so this is a best effort.',
    );
    // With an empty plan the limit still shows, and does not start with a stray full stop.
    expect(fitNotes({ ...fits, approximate: true }, true)).toBe(
      'A lesson with no week list was assumed to meet every week',
    );
  });
});

describe('countKind', () => {
  it('counts the rows with one kind of answer', () => {
    const row = (kind: Fit['kind']): FitRow => ({
      course: course('CS5000', []),
      fit: { kind, text: '', conflicts: [], examClashes: [], approximate: false, complete: true, sameClass: [] },
    });
    const rows = [row('fits'), row('exam-clash'), row('clash'), row('exam-clash')];
    expect(countKind(rows, 'exam-clash')).toBe(2);
    expect(countKind(rows, 'no-timetable')).toBe(0);
  });
});

describe('holidayTag', () => {
  it('cuts the calendar name at its first comma', () => {
    expect(holidayTag('Public holiday, the Monday after Chinese New Year')).toBe('Public holiday');
    expect(holidayTag('Good Friday')).toBe('Good Friday');
    expect(holidayTag('Hari Raya Puasa')).toBe('Hari Raya Puasa');
    expect(holidayTag(', odd')).toBe(', odd');
  });

  it('never invents the word "holiday" for a date the calendar does not call one', () => {
    for (const { name, tag } of HOLIDAYS) {
      // A date with its own short tag shows that; any other shows its name cut at the first comma.
      const shown = tag ?? holidayTag(name);
      if (tag === undefined) expect(name.startsWith(shown)).toBe(true);
      expect(shown.length).toBeLessThanOrEqual(24);
      if (!/holiday/i.test(name)) expect(shown).not.toMatch(/holiday/i);
    }
  });
});

describe('isRepeatClick', () => {
  it('is true only for the second and later clicks of a double click', () => {
    expect(isRepeatClick({ detail: 0 })).toBe(false); // a keyboard press
    expect(isRepeatClick({ detail: 1 })).toBe(false);
    expect(isRepeatClick({ detail: 2 })).toBe(true);
    expect(isRepeatClick({ detail: 3 })).toBe(true);
  });
});

describe('storageWorks', () => {
  it('is true for a store that keeps what it is given, and leaves nothing behind', () => {
    const items = new Map<string, string>();
    const store = {
      setItem: (k: string, v: string) => void items.set(k, v),
      getItem: (k: string) => items.get(k) ?? null,
      removeItem: (k: string) => void items.delete(k),
    };
    expect(storageWorks(store)).toBe(true);
    expect(items.size).toBe(0);
  });

  it('is false when the store throws, as a private window or a full disk does', () => {
    const refuse = () => {
      throw new Error('QuotaExceededError');
    };
    expect(storageWorks({ setItem: refuse, getItem: () => null, removeItem: () => undefined })).toBe(false);
    expect(storageWorks({ setItem: () => undefined, getItem: refuse, removeItem: () => undefined })).toBe(false);
  });

  it('is false when the store accepts a value and then does not hold it', () => {
    expect(storageWorks({ setItem: () => undefined, getItem: () => null, removeItem: () => undefined })).toBe(false);
  });
});

describe('saveText', () => {
  const keeping = () => {
    const items = new Map<string, string>();
    return {
      items,
      store: {
        setItem: (k: string, v: string) => void items.set(k, v),
        getItem: (k: string) => items.get(k) ?? null,
        removeItem: (k: string) => void items.delete(k),
      },
    };
  };

  it('is true when the text was stored or the key removed, and leaves no probe behind', () => {
    const { items, store } = keeping();
    expect(saveText('k', 'c=CS5242', store)).toBe(true);
    expect(items.get('k')).toBe('c=CS5242');
    expect(saveText('k', null, store)).toBe(true);
    expect(items.size).toBe(0);
  });

  it('is false when the browser refuses, drops the write, or would refuse the next write', () => {
    const refuse = (): never => {
      throw new Error('SecurityError');
    };
    expect(saveText('k', 'x', { setItem: refuse, getItem: refuse, removeItem: refuse })).toBe(false);
    expect(saveText('k', 'x', { setItem: () => undefined, getItem: () => null, removeItem: () => undefined })).toBe(
      false,
    );
    // Removing works, but nothing could be written later: not a saved plan.
    expect(saveText('k', null, { setItem: refuse, getItem: () => null, removeItem: () => undefined })).toBe(false);
  });
});

describe('otherCourses', () => {
  it('names the courses marked as taken that it leaves out, so the page can say which', () => {
    const offered = ['IT5001', 'IT5003', 'IT5004', 'CS5242'].map((code) => course(code, []));
    const taken = new Set(['IT5001', 'IT5003', 'IT5004']);
    const isTaken = (code: string) => taken.has(code);
    // IT5003 is in the plan, so it is not one of the other courses at all.
    const out = otherCourses(offered, new Set(['IT5003']), isTaken, false);
    expect(out.courses.map((c) => c.code)).toEqual(['CS5242']);
    expect(out.takenOut).toEqual(['IT5001', 'IT5004']);
    expect(out.takenHere).toBe(2);
    const shown = otherCourses(offered, new Set(['IT5003']), isTaken, true);
    expect(shown.courses.map((c) => c.code)).toEqual(['IT5001', 'IT5004', 'CS5242']);
    expect(shown.takenOut).toEqual([]);
    expect(shown.takenHere).toBe(2);
  });
});

describe('viewMemory', () => {
  beforeEach(() => forget());

  it('starts with no week and no filters', () => {
    expect(recall()).toEqual({
      week: null,
      fit: { query: '', group: 'all', level: 'all', onlyFit: null, showTaken: false },
      rankTaken: false,
    });
  });

  it('keeps the week and each filter that was touched, and nothing else', () => {
    rememberWeek(9);
    rememberFit({ query: 'learning' });
    rememberFit({ onlyFit: false });
    rememberFit({ showTaken: true });
    expect(recall()).toEqual({
      week: 9,
      fit: { query: 'learning', group: 'all', level: 'all', onlyFit: false, showTaken: true },
      rankTaken: false,
    });
    rememberRankTaken(true);
    expect(recall().rankTaken).toBe(true);
    expect(recall().fit.showTaken).toBe(true);
  });

  it('forgets everything on request', () => {
    rememberWeek(4);
    rememberFit({ level: 4000 });
    forget();
    expect(recall().week).toBeNull();
    expect(recall().fit.level).toBe('all');
  });
});
