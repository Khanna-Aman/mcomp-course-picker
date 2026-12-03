import { act, render } from '@testing-library/react';
import { EMPTY_PLAN, MAX_COURSES } from '../lib/plan';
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

function mount(): { current: () => Store } {
  let latest: Store | null = null;
  function Probe() {
    latest = useStore();
    return null;
  }
  render(
    <StoreProvider catalogue={CATALOGUE} route={{ view: 'courses', param: null, query: '' }}>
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
