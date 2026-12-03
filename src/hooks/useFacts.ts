import { useEffect, useState } from 'react';
import type { FactFile } from '../lib/facts';

export type FactsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; file: FactFile; byId: ReadonlyMap<string, FactFile['facts'][number]> };

let cached: Promise<FactsState> | null = null;

function load(): Promise<FactsState> {
  // The fact file is its own chunk, fetched once, so the planner does not wait for it.
  cached ??= import('../data/facts.json')
    .then((mod): FactsState => {
      const file = mod.default as FactFile;
      return { status: 'ready', file, byId: new Map(file.facts.map((f) => [f.id, f])) };
    })
    .catch((): FactsState => {
      cached = null;
      return { status: 'error' };
    });
  return cached;
}

/** The sourced fact base behind the Rules page, the plan checks and the course notes. */
export function useFacts(): FactsState {
  const [state, setState] = useState<FactsState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void load().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
