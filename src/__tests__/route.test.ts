import { buildHash, parseHash } from '../lib/route';

describe('hash routes', () => {
  it('defaults to the planner', () => {
    expect(parseHash('')).toEqual({ view: 'planner', param: null, query: '' });
    expect(parseHash('#/')).toEqual({ view: 'planner', param: null, query: '' });
    expect(parseHash('#/nonsense')).toEqual({ view: 'planner', param: null, query: '' });
  });

  it('reads a view, a parameter and a query', () => {
    expect(parseHash('#/courses/CS5242')).toEqual({ view: 'courses', param: 'CS5242', query: '' });
    expect(parseHash('#/planner?c=IT5003,CS5242')).toEqual({ view: 'planner', param: null, query: 'c=IT5003,CS5242' });
  });

  it('survives a badly encoded parameter', () => {
    expect(parseHash('#/courses/%E0%A4%A').param).toBeNull();
  });

  it('falls back to the bare view when a parameter cannot be encoded', () => {
    expect(buildHash('courses', 'CS\uD800')).toBe('#/courses');
    expect(buildHash('courses', '\uDC00', 'x=1')).toBe('#/courses?x=1');
  });

  it('opens the Find by topic page at #/shortlist, and at the old #/quiz address too', () => {
    expect(buildHash('shortlist')).toBe('#/shortlist');
    expect(parseHash('#/shortlist')).toEqual({ view: 'shortlist', param: null, query: '' });
    expect(parseHash('#/quiz')).toEqual({ view: 'shortlist', param: null, query: '' });
    expect(parseHash('#/quiz?x=1')).toEqual({ view: 'shortlist', param: null, query: 'x=1' });
  });

  it('builds the hash it can parse', () => {
    expect(buildHash('courses', 'CS5242')).toBe('#/courses/CS5242');
    expect(buildHash('planner', null, 'c=IT5003')).toBe('#/planner?c=IT5003');
    expect(parseHash(buildHash('rules'))).toEqual({ view: 'rules', param: null, query: '' });
  });
});
