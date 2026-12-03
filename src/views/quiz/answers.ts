import { TOPICS } from '../../lib/cards';
import type { Topic } from '../../lib/cards';
import { NO_ANSWERS } from '../../lib/quiz';
import type { Answers } from '../../lib/quiz';
import { DAYS } from '../../lib/types';
import type { Day } from '../../lib/types';

/**
 * The quiz answers as they are kept for one browser tab. They sit in
 * sessionStorage, so they survive a reload and a visit to another page of the
 * site, and are gone when the tab closes. Nothing is sent anywhere.
 * Whatever is read back is treated as untrusted text: one unexpected value
 * and the whole record is dropped in favour of NO_ANSWERS. That includes a
 * record kept by an earlier version of the quiz, which asked more questions.
 */

export const STORAGE_KEY = 'mcp-quiz';

/** The days the quiz offers. NUSMods lists no Sunday class for any course in scope. */
export const QUIZ_DAYS: readonly Day[] = DAYS.filter((d) => d !== 'Sunday');

export const TOPIC_KEYS = Object.keys(TOPICS) as Topic[];

const TIME: readonly Answers['time'][] = ['evening', 'daytime', 'any'];
const EXAM: readonly Answers['exam'][] = ['none', 'any'];

const KEYS: readonly (keyof Answers)[] = ['topics', 'time', 'exam', 'freeDays', 'level5000Only'];

function oneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

/** A list of distinct allowed values, returned in the order of `allowed`. Null on anything else. */
function subset<T extends string>(allowed: readonly T[], value: unknown): T[] | null {
  if (!Array.isArray(value) || value.length > allowed.length) return null;
  if (!value.every((v) => oneOf(allowed, v))) return null;
  if (new Set(value).size !== value.length) return null;
  return allowed.filter((a) => value.includes(a));
}

/**
 * Reads a stored record. `offered` is the list of topics the form shows: a
 * stored topic with no checkbox would score without the reader seeing why,
 * so it counts as unexpected too.
 */
export function parseAnswers(raw: string | null | undefined, offered: readonly Topic[] = TOPIC_KEYS): Answers {
  if (!raw) return NO_ANSWERS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return NO_ANSWERS;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return NO_ANSWERS;
  const record = data as Record<string, unknown>;
  const names = Object.keys(record);
  if (names.length !== KEYS.length || !KEYS.every((k) => names.includes(k))) return NO_ANSWERS;

  const topics = subset(
    TOPIC_KEYS.filter((t) => offered.includes(t)),
    record.topics,
  );
  const freeDays = subset(QUIZ_DAYS, record.freeDays);
  if (topics === null || freeDays === null) return NO_ANSWERS;
  if (!oneOf(TIME, record.time) || !oneOf(EXAM, record.exam)) return NO_ANSWERS;
  if (typeof record.level5000Only !== 'boolean') return NO_ANSWERS;

  return {
    topics,
    time: record.time,
    exam: record.exam,
    freeDays,
    level5000Only: record.level5000Only,
  };
}

export function serializeAnswers(a: Answers): string {
  return JSON.stringify({
    topics: a.topics,
    time: a.time,
    exam: a.exam,
    freeDays: a.freeDays,
    level5000Only: a.level5000Only,
  });
}

/** True when nothing differs from NO_ANSWERS, the filter included. */
export function isUntouched(a: Answers): boolean {
  return serializeAnswers(a) === serializeAnswers(NO_ANSWERS);
}

/** Storage can be missing or blocked (private mode, a strict browser setting). The quiz then starts empty. */
export function loadAnswers(offered: readonly Topic[] = TOPIC_KEYS): Answers {
  try {
    return parseAnswers(window.sessionStorage.getItem(STORAGE_KEY), offered);
  } catch {
    return NO_ANSWERS;
  }
}

/**
 * Keeps the answers for this tab. Returns false when the browser refused
 * (storage blocked or full): the answers then last only while the quiz page
 * stays open, and the page says so.
 */
export function saveAnswers(a: Answers): boolean {
  try {
    if (isUntouched(a)) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, serializeAnswers(a));
    return true;
  } catch {
    return false;
  }
}

/** Adds the item if it is absent, removes it if present, and keeps the order of `order`. */
export function toggled<T>(list: readonly T[], item: T, order: readonly T[]): T[] {
  const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  return order.filter((x) => next.includes(x));
}
