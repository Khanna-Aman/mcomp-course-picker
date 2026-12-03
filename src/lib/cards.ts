/**
 * Card data that does not come from NUSMods timetables: the topic tags this
 * site gave each course, chosen from its NUSMods description. Stored in
 * src/data/cards.json. This site does not read or summarise student reviews;
 * each course card links to the course's page on NUSMods, where they are.
 */

export const TOPICS = {
  'machine-learning': 'Machine learning',
  'deep-learning': 'Deep learning',
  'nlp-llm': 'Language models and NLP',
  'computer-vision': 'Computer vision',
  'reinforcement-learning': 'Reinforcement learning',
  'ai-agents': 'AI agents',
  'data-analytics': 'Data analytics',
  'data-engineering': 'Big data systems',
  databases: 'Databases',
  'distributed-systems': 'Distributed systems',
  cloud: 'Cloud',
  'operating-systems': 'Operating systems',
  networks: 'Networks',
  security: 'Security',
  cryptography: 'Cryptography',
  'software-engineering': 'Software engineering',
  'programming-languages': 'Programming languages',
  'algorithms-theory': 'Algorithms and theory',
  'hci-design': 'HCI and design',
  'graphics-games': 'Graphics and games',
  'robotics-iot': 'Robotics and IoT',
  bioinformatics: 'Bioinformatics',
  quantum: 'Quantum computing',
  fintech: 'Financial technology',
  'digital-business': 'Digital business',
  'governance-law-ethics': 'Governance, law and ethics',
} as const;

export type Topic = keyof typeof TOPICS;

export interface Card {
  code: string;
  /** The first topic is the course's main topic. */
  topics: Topic[];
}

export interface CardFile {
  cards: Card[];
}

/** The course's page on NUSMods. Its timetable, description and student reviews are there. */
export function nusmodsCourseUrl(code: string): string {
  return `https://nusmods.com/courses/${encodeURIComponent(code)}`;
}
