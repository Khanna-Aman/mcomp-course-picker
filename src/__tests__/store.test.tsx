import { act, render } from '@testing-library/react';
import { EMPTY_PLAN, encodePlan, MAX_COURSES, MAX_TAKEN } from '../lib/plan';
import type { Catalogue } from '../lib/types';
import { refuseStorage } from '../setupTests';
import { StoreProvider } from '../state/StoreProvider';
import { useStore, withCourseToggled } from '../state/store';
import type { Store } from '../state/store';
import { course, lesson } from './fixtures';

const codes = Array.from({ length: MAX_COURSES + 1 }, (_, i) => `ZZ${5001 + i}`);
const CATALOGUE: Catalogue = {
  acadYear: '2026/2027',
  generatedAt: '2026-12-03T06:50:19.132Z',
  source: 'test',
  courses: codes.map((code) => course(code, [lesson('Lecture', '1', 'Monday', '0900', '1000')])),
};

function mount(query = ''): { current: () => Store } {
  let latest: Store | null = null;
  function Probe() {
    latest = useStore();
    return null;
  }
  render(
    <StoreProvider catalogue={CATALOGUE} route={{ view: query ? 'planner' : 'courses', param: null, query }}>
      <Probe />
    </StoreProvider>,
  );
  return {
    current: () => {
      if (!latest) throw new Error('store not mounted');
      return latest;
    },
  };
}

describe('withCourseToggled', () => {
  it('adds and removes, and gives a full plan no new course', () => {
    const one = withCourseToggled(EMPTY_PLAN, 'ZZ5001');
    expect(one.courses).toEqual(['ZZ5001']);
    expect(withCourseToggled(one, 'ZZ5001').courses).toEqual([]);
    const full = { ...EMPTY_PLAN, courses: codes.slice(0, MAX_COURSES) };
    expect(withCourseToggled(full, codes[MAX_COURSES])).toBe(full);
    expect(withCourseToggled(full, codes[0]).courses).toHaveLength(MAX_COURSES - 1);
  });
});

describe('the store', () => {
  it('refuses a thirteenth course, so nothing is lost on the next reload', () => {
    const store = mount();
    for (const code of codes.slice(0, MAX_COURSES)) {
      let added = false;
      act(() => {
        added = store.current().toggleCourse(code);
      });
      expect(added).toBe(true);
    }
    let refused = true;
    act(() => {
      refused = store.current().toggleCourse(codes[MAX_COURSES]);
    });
    expect(refused).toBe(false);
    expect(store.current().plan.courses).toHaveLength(MAX_COURSES);
    expect(store.current().has(codes[MAX_COURSES])).toBe(false);
    expect(window.localStorage.getItem('mcp-plan')).not.toContain(codes[MAX_COURSES]);
    // Removing still works on a full plan.
    act(() => {
      store.current().toggleCourse(codes[0]);
    });
    expect(store.current().plan.courses).toHaveLength(MAX_COURSES - 1);
  });

  it('says the plan is saved only when the browser kept it', () => {
    const store = mount();
    expect(store.current().planSaved).toBe(true);
    act(() => {
      store.current().toggleCourse('ZZ5001');
    });
    expect(store.current().planSaved).toBe(true);
    expect(window.localStorage.getItem('mcp-plan')).toBe('c=ZZ5001');
  });

  it('says it is not saved when the browser refuses storage, and keeps the plan for the visit', () => {
    refuseStorage();
    const store = mount();
    expect(store.current().planSaved).toBe(false);
    act(() => {
      store.current().toggleCourse('ZZ5001');
    });
    expect(store.current().plan.courses).toEqual(['ZZ5001']);
    expect(store.current().planSaved).toBe(false);
  });
});

describe('the courses marked as taken', () => {
  const TAKEN_KEY = 'mcp-taken';

  it('saves them under their own key, apart from the plan', () => {
    const store = mount();
    act(() => {
      store.current().toggleTaken('ZZ5001');
      store.current().toggleTaken('IT5001');
    });
    expect(store.current().taken).toEqual(['ZZ5001', 'IT5001']);
    expect(store.current().isTaken('IT5001')).toBe(true);
    expect(store.current().takenCourses.map((c) => c.code)).toEqual(['ZZ5001']);
    expect(store.current().unknownTaken).toEqual(['IT5001']);
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('ZZ5001,IT5001');
    expect(window.localStorage.getItem('mcp-plan')).toBeNull();

    act(() => {
      store.current().toggleTaken('ZZ5001');
      store.current().toggleTaken('IT5001');
    });
    expect(window.localStorage.getItem(TAKEN_KEY)).toBeNull();
  });

  it('reads a stored list strictly and refuses one more than the cap', () => {
    const full = Array.from({ length: MAX_TAKEN }, (_, i) => `QQ${5000 + i}`);
    window.localStorage.setItem(TAKEN_KEY, [...full, 'QQ6000', 'junk'].join(','));
    const store = mount();
    expect(store.current().taken).toEqual(full);
    let added = true;
    act(() => {
      added = store.current().toggleTaken('ZZ5001');
    });
    expect(added).toBe(false);
    expect(store.current().isTaken('ZZ5001')).toBe(false);
  });

  it('never puts them in the plan, and a plan from a link leaves them as they are', () => {
    window.localStorage.setItem(TAKEN_KEY, 'ZZ5001,ZZ5002');
    window.localStorage.setItem('mcp-plan', 'c=ZZ5003');
    const store = mount('c=ZZ5004');
    expect(store.current().pendingPlan).not.toBeNull();
    expect(encodePlan(store.current().plan)).not.toMatch(/ZZ5001|ZZ5002/);
    act(() => {
      store.current().acceptPending();
    });
    expect(store.current().plan.courses).toEqual(['ZZ5004']);
    expect(store.current().taken).toEqual(['ZZ5001', 'ZZ5002']);
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('ZZ5001,ZZ5002');
  });

  it('adopts a link with no saved plan and still leaves them as they are', () => {
    window.localStorage.setItem(TAKEN_KEY, 'ZZ5001');
    const store = mount('c=ZZ5004');
    expect(store.current().plan.courses).toEqual(['ZZ5004']);
    expect(store.current().taken).toEqual(['ZZ5001']);
  });

  it('says they are not saved when the browser refuses storage, and keeps them for the visit', () => {
    refuseStorage();
    const store = mount();
    act(() => {
      store.current().toggleTaken('ZZ5001');
    });
    expect(store.current().taken).toEqual(['ZZ5001']);
    expect(store.current().planSaved).toBe(false);
  });

  it('takes the copy another tab saved, so marking here does not undo a mark made there', () => {
    const store = mount();
    act(() => {
      store.current().toggleTaken('ZZ5001');
    });
    // Another tab, opened before, marks ZZ5002 on a list that already holds ZZ5001; the browser tells this tab.
    act(() => {
      window.localStorage.setItem(TAKEN_KEY, 'ZZ5001,ZZ5002');
      window.dispatchEvent(new StorageEvent('storage', { key: TAKEN_KEY, newValue: 'ZZ5001,ZZ5002' }));
    });
    expect(store.current().taken).toEqual(['ZZ5001', 'ZZ5002']);
    act(() => {
      store.current().toggleTaken('ZZ5003');
    });
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('ZZ5001,ZZ5002,ZZ5003');

    // Other keys change nothing; a cleared store (key null) is read again.
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'mcp-theme', newValue: 'dark' }));
    });
    expect(store.current().taken).toEqual(['ZZ5001', 'ZZ5002', 'ZZ5003']);
    act(() => {
      window.localStorage.removeItem(TAKEN_KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(store.current().taken).toEqual([]);
  });
});
