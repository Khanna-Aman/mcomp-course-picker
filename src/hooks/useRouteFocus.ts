import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Route } from '../lib/route';

/** Set on each history entry the site has shown, so a return to it can be told from a new visit. */
const SEEN = 'mcpSeen';

/** True when the current history entry was shown before: the reader came back to it with Back or Forward. */
function returning(): boolean {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && (state as Record<string, unknown>)[SEEN] === true;
}

function markSeen(): void {
  try {
    const state: unknown = window.history.state;
    const kept = typeof state === 'object' && state !== null ? state : {};
    window.history.replaceState({ ...kept, [SEEN]: true }, '');
  } catch {
    // A browser that refuses: every later route change then counts as a new visit and scrolls to the top.
  }
}

/**
 * After a route change (a link in the masthead, or the browser's Back button)
 * focus moves to the new page's heading, so a screen reader says where the
 * reader now is and the keyboard starts from the top of that page. Nothing
 * moves on the first load.
 *
 * On a new visit the heading is scrolled into view. On Back or Forward the
 * browser puts the page back where the reader left it, and focus moves
 * without scrolling, so that place is kept. Focus waits one frame: the page
 * fills in its sourced text just after it mounts, and a heading focused before
 * that makes the browser restore the wrong place.
 *
 * A route with a parameter (#/rules/<fact-id>, #/courses/CS5242) points at
 * something inside the page, and that page moves focus to it itself, so it is
 * left alone here. The page's first h2 takes focus; while it is not there yet
 * (the Rules page loads its file), `main` takes it instead.
 */
export function useRouteFocus(route: Route, main: RefObject<HTMLElement>): void {
  const key = `${route.view}/${route.param ?? ''}`;
  const previous = useRef(key);
  const inPage = route.param !== null;

  useEffect(() => {
    const back = returning();
    markSeen();
    if (previous.current === key) return undefined;
    previous.current = key;
    if (inPage) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const container = main.current;
      if (!container) return;
      const target = container.querySelector<HTMLElement>('h2') ?? container;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: back });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [key, inPage, main]);
}
