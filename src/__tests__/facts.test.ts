import { readFileSync } from 'node:fs';
import factFile from '../data/facts.json';
import { CALENDAR_FACTS } from '../lib/calendar';
import { EXAM_DATE_FACTS, examFactIds, SECTIONS } from '../lib/facts';
import type { FactFile } from '../lib/facts';
import type { Catalogue } from '../lib/types';

/**
 * Integrity checks on the published fact file. These cannot prove a statement
 * true (the sources were read for that), but they stop a row from shipping
 * without a source, a quote or a date, and they keep the site's own words in
 * the site's style.
 */

const FILE = factFile as FactFile;
const catalogue = JSON.parse(readFileSync('public/data/catalogue.json', 'utf8')) as Catalogue;
const codes = new Set(catalogue.courses.map((c) => c.code));
const DASH = /[–—]/;

describe('the fact file', () => {
  it('has a read date and a real body of facts', () => {
    expect(FILE.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(FILE.facts.length).toBeGreaterThan(50);
    expect(FILE.facts.some((f) => f.core)).toBe(true);
  });

  it('gives every fact a unique id, a known section, a statement and a quoted public source', () => {
    const ids = FILE.facts.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FILE.facts) {
      expect(f.id, f.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(Object.keys(SECTIONS), f.id).toContain(f.section);
      expect(f.topic.trim(), f.id).not.toBe('');
      expect(f.statement.trim().length, f.id).toBeGreaterThan(20);
      expect(['sourced', 'sources-conflict'], f.id).toContain(f.status);
      expect(f.sources.length, f.id).toBeGreaterThan(0);
      for (const s of f.sources) {
        expect(s.url, f.id).toMatch(/^https?:\/\/[^\s]+$/);
        expect(s.quote.trim(), f.id).not.toBe('');
      }
    }
  });

  it('gives a fact that reports a disagreement at least two quotes to compare', () => {
    for (const f of FILE.facts.filter((x) => x.status === 'sources-conflict')) {
      expect(f.sources.length, f.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('cross-links only to facts that exist', () => {
    const ids = new Set(FILE.facts.map((f) => f.id));
    for (const f of FILE.facts) {
      for (const other of f.seeAlso) {
        expect(ids.has(other), `${f.id} links to ${other}`).toBe(true);
        expect(other, f.id).not.toBe(f.id);
      }
    }
    for (const q of FILE.openQuestions) {
      for (const other of q.related) expect(ids.has(other), `question links to ${other}`).toBe(true);
    }
  });

  it('attaches every course note to a course in the snapshot, with a quoted source', () => {
    for (const n of FILE.courseNotes) {
      expect(codes.has(n.code), n.code).toBe(true);
      expect(n.note.trim().length, n.code).toBeGreaterThan(20);
      expect(n.sources.length, n.code).toBeGreaterThan(0);
      for (const s of n.sources) {
        expect(s.url, n.code).toMatch(/^https?:\/\//);
        expect(s.quote.trim(), n.code).not.toBe('');
      }
    }
  });

  it('gives every open question a section and somewhere to look', () => {
    for (const q of FILE.openQuestions) {
      expect(Object.keys(SECTIONS), q.question).toContain(q.section);
      expect(q.question, q.question).toContain('?');
      expect(q.where.trim(), q.question).not.toBe('');
    }
  });

  it('never addresses the reader as a rule-giver and uses no em or en dash in its own words', () => {
    for (const f of FILE.facts) {
      const own = `${f.topic} ${f.statement} ${f.caveat}`;
      expect(own, f.id).not.toMatch(DASH);
      // A source may say "you" inside its quoted words; the site's own words never do.
      const outsideQuotes = f.statement.replace(/"[^"]*"/g, '');
      expect(outsideQuotes, f.id).not.toMatch(/\b[Yy]ou (must|cannot|can|may|should|need)\b/);
    }
    for (const n of FILE.courseNotes) expect(n.note, n.code).not.toMatch(DASH);
    for (const q of FILE.openQuestions) expect(`${q.question} ${q.why} ${q.where}`, q.question).not.toMatch(DASH);
  });

  it('holds every fact a page cites by id', () => {
    const ids = new Set(FILE.facts.map((f) => f.id));
    const cited = [
      ...Object.values(CALENDAR_FACTS),
      ...EXAM_DATE_FACTS.values(),
      'electives-load-min-max',
      'electives-level-4000-cap',
      'capstone-two-options',
      'electives-paired-codes',
      'electives-precluded',
      'structure-essential-requisites',
      'data-nusmods-status',
      'data-nusmods-overlap',
      'structure-attendance',
    ];
    for (const id of cited) expect(ids.has(id), id).toBe(true);
  });

  it('maps each course with an exam-date row to a fact that exists and names that course', () => {
    const byId = new Map(FILE.facts.map((f) => [f.id, f]));
    expect(EXAM_DATE_FACTS.size).toBeGreaterThan(0);
    for (const [code, id] of EXAM_DATE_FACTS) {
      const fact = byId.get(id);
      expect(fact, `${code} maps to ${id}`).toBeDefined();
      expect(fact?.statement, id).toContain(code);
      expect(codes.has(code), `${code} is in the snapshot`).toBe(true);
    }
  });

  it('finds the exam-date rows for a list of codes, each once and in order', () => {
    expect(examFactIds(['CS4218', 'IT5002', 'IT5002'])).toEqual(['sched-it5002-exam-date']);
    expect(examFactIds(['CS4218', 'constructor', 'toString'])).toEqual([]);
    expect(examFactIds([])).toEqual([]);
  });

  it('never ships an editing note or an internal id in text a student reads', () => {
    const ids = FILE.facts.map((f) => f.id);
    const texts = [
      ...FILE.facts.flatMap((f) => [f.statement, f.caveat]),
      ...FILE.courseNotes.map((n) => n.note),
      ...FILE.openQuestions.flatMap((q) => [q.question, q.why, q.where]),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(/^\s*(statement|caveat|note)\s*(unchanged|:)/i);
      expect(text).not.toMatch(/\bunchanged\.\s*(caveat|statement)\b/i);
      for (const id of ids) expect(text.includes(id), `${id} printed in: ${text.slice(0, 60)}`).toBe(false);
    }
  });
});
