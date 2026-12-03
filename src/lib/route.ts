/** Hash routes, so the site works from any path on a static host. */

export const VIEWS = ['planner', 'courses', 'rules', 'shortlist', 'about'] as const;
export type View = (typeof VIEWS)[number];

/**
 * Old names that still open a page. The Find by topic page (#/shortlist,
 * after the list it builds) was once at #/quiz, and links to it have been
 * shared, so #/quiz opens it too. The address bar keeps the old name.
 */
const ALIASES: Readonly<Record<string, View>> = { quiz: 'shortlist' };

export interface Route {
  view: View;
  /** Path segment after the view, for example a course code in #/courses/CS5242. */
  param: string | null;
  /** Raw query string after "?", without the question mark. */
  query: string;
}

function viewOf(name: string): View {
  if ((VIEWS as readonly string[]).includes(name)) return name as View;
  return Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : 'planner';
}

export function parseHash(hash: string): Route {
  const trimmed = hash.replace(/^#\/?/, '');
  const cut = trimmed.indexOf('?');
  const path = cut === -1 ? trimmed : trimmed.slice(0, cut);
  const query = cut === -1 ? '' : trimmed.slice(cut + 1);
  const [first = '', second = ''] = path.split('/');
  const view = viewOf(first);
  let param: string | null = null;
  if (second) {
    try {
      param = decodeURIComponent(second);
    } catch {
      param = null;
    }
  }
  return { view, param, query };
}

export function buildHash(view: View, param?: string | null, query?: string): string {
  let path: string = view;
  if (param) {
    try {
      path = `${view}/${encodeURIComponent(param)}`;
    } catch {
      // A lone surrogate cannot be encoded. Fall back to the bare view.
    }
  }
  return `#/${path}${query ? `?${query}` : ''}`;
}
