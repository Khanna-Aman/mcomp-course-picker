import realFacts from '../data/facts.json';
import { factsBySection, hostOf, notesFor, onlyFromNusmods, sourceLabel } from '../lib/facts';
import type { Fact, FactFile } from '../lib/facts';
import { countFacts, resolveAnchor, sectionViews } from '../views/rules/logic';

const fact = (id: string, over: Partial<Fact> = {}): Fact => ({
  id,
  section: 'structure',
  topic: `Topic ${id}`,
  statement: `Statement ${id}.`,
  core: false,
  status: 'sourced',
  caveat: '',
  sources: [{ url: 'https://www.comp.nus.edu.sg/programmes/pg/mcomp-gen/', locator: 'Section A', quote: 'Quoted.' }],
  seeAlso: [],
  ...over,
});

const file: FactFile = {
  readOn: '2026-12-03',
  facts: [
    fact('a-detail'),
    fact('b-core', { core: true, statement: 'Annex A says at most two level 4000 courses.' }),
    fact('c-reg', { section: 'coursereg', core: true, caveat: 'Round 1 only.' }),
    fact('d-cal', { section: 'calendar-policy' }),
  ],
  courseNotes: [
    { id: 'n1', code: 'IT5003', note: 'A note.', sources: [] },
    { id: 'n2', code: 'IT5002', note: 'Another.', sources: [] },
  ],
  openQuestions: [{ section: 'coursereg', question: 'Which round?', why: 'It matters.', where: 'Ask.', related: [] }],
};

describe('fact file helpers', () => {
  it('groups by section with core facts first', () => {
    const by = factsBySection(file);
    expect(by.get('structure')?.map((f) => f.id)).toEqual(['b-core', 'a-detail']);
    expect(by.get('data')).toEqual([]);
  });

  it('finds the notes for one course', () => {
    expect(notesFor(file, 'IT5003').map((n) => n.note)).toEqual(['A note.']);
    expect(notesFor(file, 'CS5242')).toEqual([]);
  });

  it('knows when a row rests on NUSMods alone', () => {
    const src = (url: string) => ({ url, locator: '', quote: 'q' });
    expect(onlyFromNusmods([src('https://api.nusmods.com/v2/2026-2027/modules/IT5003.json')])).toBe(true);
    expect(
      onlyFromNusmods([
        src('https://nusmods.com/courses/IT5003'),
        src('https://github.com/nusmodifications/nusmods/blob/master/x.ts'),
      ]),
    ).toBe(true);
    expect(
      onlyFromNusmods([src('https://nusmods.com/faq'), src('https://www.comp.nus.edu.sg/programmes/pg/mcomp-gen/')]),
    ).toBe(false);
    expect(onlyFromNusmods([src('https://github.com/someone-else/nusmods')])).toBe(false);
    expect(onlyFromNusmods([src('https://nusmods.com.example.org/x')])).toBe(false);
    expect(onlyFromNusmods([src('not a url')])).toBe(false);
    expect(onlyFromNusmods([])).toBe(false);
  });

  it('shows a short host for a source and nothing for a bad URL', () => {
    expect(hostOf('https://www.comp.nus.edu.sg/programmes/pg/mcomp-gen/')).toBe('comp.nus.edu.sg');
    expect(hostOf('not a url')).toBe('');
  });

  it('names a source by its site and its page, so two links to one site read differently', () => {
    expect(sourceLabel('https://www.comp.nus.edu.sg/')).toBe('comp.nus.edu.sg');
    expect(sourceLabel('https://www.comp.nus.edu.sg/contactus')).toBe('comp.nus.edu.sg/contactus');
    expect(sourceLabel('https://www.comp.nus.edu.sg/programmes/pg/mcomp-gen/')).toBe('comp.nus.edu.sg/…/mcomp-gen');
    expect(sourceLabel('https://example.org/files/Annex%20A.pdf')).toBe('example.org/…/Annex A.pdf');
    expect(sourceLabel('https://example.org/a/%E0%A4%A')).toBe('example.org/…/%E0%A4%A');
    expect(sourceLabel('not a url')).toBe('');
  });

  it('keeps a folder named for a year, so two years of one file read differently', () => {
    expect(sourceLabel('https://api.nusmods.com/v2/2026-2027/moduleList.json')).toBe(
      'api.nusmods.com/…/2026-2027/moduleList.json',
    );
    expect(sourceLabel('https://api.nusmods.com/v2/2027-2028/moduleList.json')).toBe(
      'api.nusmods.com/…/2027-2028/moduleList.json',
    );
    expect(sourceLabel('https://example.org/2026/a%20b.pdf')).toBe('example.org/2026/a b.pdf');
    // A month folder is not a year: the label stays short.
    expect(sourceLabel('https://www.comp.nus.edu.sg/wp-content/uploads/2026/11/Annex.pdf')).toBe(
      'comp.nus.edu.sg/…/Annex.pdf',
    );
    // Every source link in the fact file now reads differently, except one page reached with and without "www.".
    const urls = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') {
        for (const [key, inner] of Object.entries(value)) {
          if (key === 'url' && typeof inner === 'string') urls.add(inner);
          else walk(inner);
        }
      }
    };
    walk(realFacts);
    expect(urls.size).toBeGreaterThan(50);
    const byLabel = new Map<string, Set<string>>();
    for (const url of urls) {
      const key = sourceLabel(url);
      byLabel.set(key, (byLabel.get(key) ?? new Set()).add(new URL(url).pathname));
    }
    for (const [label, paths] of byLabel) expect([label, paths.size]).toEqual([label, 1]);
  });
});

describe('sectionViews', () => {
  it('keeps the fixed section order, splits core from detail and drops empty sections', () => {
    const views = sectionViews(file, '');
    expect(views.map((v) => v.key)).toEqual(['structure', 'coursereg', 'calendar-policy']);
    expect(views[0].core.map((f) => f.id)).toEqual(['b-core']);
    expect(views[0].detail.map((f) => f.id)).toEqual(['a-detail']);
    expect(views[1].open).toHaveLength(1);
    expect(countFacts(views)).toBe(4);
  });

  it('searches topic, statement, caveat and id, every word required, any case', () => {
    expect(countFacts(sectionViews(file, 'LEVEL 4000'))).toBe(1);
    expect(countFacts(sectionViews(file, 'round'))).toBe(1);
    expect(countFacts(sectionViews(file, 'level round'))).toBe(0);
    expect(countFacts(sectionViews(file, '  '))).toBe(4);
  });

  it('hides open questions while a search is active', () => {
    expect(sectionViews(file, 'round')[0].open).toEqual([]);
  });
});

describe('resolveAnchor', () => {
  it('resolves a fact id, a section and nothing else', () => {
    expect(resolveAnchor(file, 'b-core')).toMatchObject({ kind: 'fact', fact: { id: 'b-core' } });
    expect(resolveAnchor(file, 'section-coursereg')).toEqual({ kind: 'section', key: 'coursereg' });
    expect(resolveAnchor(file, 'section-toString')).toEqual({ kind: 'none' });
    expect(resolveAnchor(file, 'missing')).toEqual({ kind: 'none' });
    expect(resolveAnchor(file, null)).toEqual({ kind: 'none' });
  });
});
