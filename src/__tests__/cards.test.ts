import cardFile from '../data/cards.json';
import { nusmodsCourseUrl, TOPICS } from '../lib/cards';
import type { CardFile } from '../lib/cards';

const FILE = cardFile as CardFile;

describe('the card file', () => {
  it('has one card per code, with known topics and none repeated', () => {
    const codes = FILE.cards.map((c) => c.code);
    expect(codes.length).toBeGreaterThan(0);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of FILE.cards) {
      for (const t of c.topics) expect(Object.keys(TOPICS), `${c.code} topic ${t}`).toContain(t);
      expect(new Set(c.topics).size, `${c.code} repeats a topic`).toBe(c.topics.length);
    }
  });

  it('holds a code and topic tags for each course and nothing else, so nothing about reviews can ship', () => {
    expect(Object.keys(cardFile)).toEqual(['cards']);
    for (const c of cardFile.cards) expect(Object.keys(c), c.code).toEqual(['code', 'topics']);
  });
});

describe('nusmodsCourseUrl', () => {
  it('gives the course page on NUSMods', () => {
    expect(nusmodsCourseUrl('CS5242')).toBe('https://nusmods.com/courses/CS5242');
  });

  it('keeps a code that is not a plain code inside the path', () => {
    expect(nusmodsCourseUrl('A/B?c#d')).toBe('https://nusmods.com/courses/A%2FB%3Fc%23d');
  });
});
