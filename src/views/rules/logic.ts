import { SECTIONS } from '../../lib/facts';
import type { Fact, FactFile, OpenQuestion, SectionKey } from '../../lib/facts';

export interface SectionView {
  key: SectionKey;
  title: string;
  /** Facts that change what a student may register for, or when. */
  core: Fact[];
  /** Everything else, shown behind a disclosure. */
  detail: Fact[];
  open: OpenQuestion[];
}

function matches(fact: Fact, needle: string): boolean {
  if (!needle) return true;
  const hay = `${fact.topic} ${fact.statement} ${fact.caveat} ${fact.id}`.toLowerCase();
  return needle
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

/** The page's sections in a fixed order, filtered by the search text. Empty sections are left out. */
export function sectionViews(file: FactFile, search: string): SectionView[] {
  const needle = search.trim();
  return (Object.keys(SECTIONS) as SectionKey[])
    .map((key) => {
      const facts = file.facts.filter((f) => f.section === key && matches(f, needle));
      return {
        key,
        title: SECTIONS[key],
        core: facts.filter((f) => f.core),
        detail: facts.filter((f) => !f.core),
        // Open questions are not searched: they show whenever their section does and no search is active.
        open: needle ? [] : file.openQuestions.filter((q) => q.section === key),
      };
    })
    .filter((s) => s.core.length + s.detail.length + s.open.length > 0);
}

export function countFacts(views: readonly SectionView[]): number {
  return views.reduce((sum, s) => sum + s.core.length + s.detail.length, 0);
}

export type Anchor = { kind: 'section'; key: SectionKey } | { kind: 'fact'; fact: Fact } | { kind: 'none' };

/** What a route such as #/rules/section-coursereg or #/rules/<fact id> points at. */
export function resolveAnchor(file: FactFile, anchor: string | null): Anchor {
  if (!anchor) return { kind: 'none' };
  if (anchor.startsWith('section-')) {
    const key = anchor.slice('section-'.length);
    if (Object.prototype.hasOwnProperty.call(SECTIONS, key)) return { kind: 'section', key: key as SectionKey };
    return { kind: 'none' };
  }
  const fact = file.facts.find((f) => f.id === anchor);
  return fact ? { kind: 'fact', fact } : { kind: 'none' };
}

/** DOM ids. Fact ids come from the fact file and are plain lowercase words and hyphens. */
export const factDomId = (id: string) => `fact-${id}`;
export const sectionDomId = (key: string) => `section-${key}`;
