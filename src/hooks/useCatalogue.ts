import { useEffect, useState } from 'react';
import type { Catalogue } from '../lib/types';

export type CatalogueState =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; catalogue: Catalogue };

function looksLikeCatalogue(v: unknown): v is Catalogue {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Partial<Catalogue>;
  return typeof c.generatedAt === 'string' && typeof c.acadYear === 'string' && Array.isArray(c.courses);
}

/** Loads the timetable snapshot that the data script wrote at build time. */
export function useCatalogue(): CatalogueState {
  const [state, setState] = useState<CatalogueState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    fetch('./data/catalogue.json')
      .then((res) => {
        if (!res.ok) throw new Error(`The timetable file answered with status ${res.status}.`);
        return res.json() as Promise<unknown>;
      })
      .then((data) => {
        if (cancelled) return;
        if (!looksLikeCatalogue(data)) throw new Error('The timetable file is not in the expected shape.');
        setState({ status: 'ready', catalogue: data });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({ status: 'error', message: err instanceof Error ? err.message : 'The timetable file did not load.' });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
