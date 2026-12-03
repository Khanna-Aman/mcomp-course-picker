import { DAYS } from './types';
import type { Day, Lesson, Offering, Weeks } from './types';

/** Small text helpers. All times are Singapore time (UTC+8, no daylight saving). */

const SGT_OFFSET_MS = 8 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function shortDay(day: Day): string {
  return day.slice(0, 3);
}

export function timeRange(startTime: string, endTime: string): string {
  return `${startTime} to ${endTime}`;
}

/** [1,2,3,7,9,10] becomes "1 to 3, 7, 9 to 10". */
export function compressWeeks(weeks: readonly number[]): string {
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1;
    parts.push(j === i ? `${sorted[i]}` : j === i + 1 ? `${sorted[i]}, ${sorted[j]}` : `${sorted[i]} to ${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

export function describeWeeks(weeks: Weeks): string {
  if (!Array.isArray(weeks)) return `${weeks.start} to ${weeks.end} (dates from NUSMods)`;
  if (weeks.length === 13) return 'every week';
  if (weeks.length === 0) return 'no weeks listed';
  const everyOther = weeks.length >= 3 && weeks.every((w, i) => i === 0 || w - weeks[i - 1] === 2);
  if (everyOther) {
    return `${weeks[0] % 2 === 1 ? 'odd' : 'even'} weeks ${weeks[0]} to ${weeks[weeks.length - 1]}`;
  }
  return `week${weeks.length === 1 ? '' : 's'} ${compressWeeks(weeks)}`;
}

export function describeLesson(l: Lesson): string {
  return `${shortDay(l.day)} ${timeRange(l.startTime, l.endTime)}, ${describeWeeks(l.weeks)}`;
}

/** One line per distinct meeting time of a lesson type, for a course card. */
export function lessonSummary(offering: Offering): { lessonType: string; times: string[] }[] {
  const byType = new Map<string, Set<string>>();
  const order = (l: Lesson) => DAYS.indexOf(l.day) * 10_000 + Number(l.startTime);
  for (const l of [...offering.lessons].sort((a, b) => order(a) - order(b))) {
    const set = byType.get(l.lessonType) ?? new Set<string>();
    byType.set(l.lessonType, set);
    set.add(describeLesson(l));
  }
  return [...byType].map(([lessonType, times]) => ({ lessonType, times: [...times] }));
}

function sgt(iso: string): Date {
  // Shift the instant so that the UTC getters read as Singapore wall-clock time.
  return new Date(Date.parse(iso) + SGT_OFFSET_MS);
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** "Tue 27 Apr 2027, 1700" in Singapore time. */
export function examStart(iso: string): string {
  const d = sgt(iso);
  return `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
}

/** "Tue 27 Apr 2027, 1700 to 1900" in Singapore time. */
export function examWindow(iso: string, durationMinutes: number | null): string {
  if (durationMinutes === null) return examStart(iso);
  const end = sgt(new Date(Date.parse(iso) + durationMinutes * 60_000).toISOString());
  return `${examStart(iso)} to ${pad(end.getUTCHours())}${pad(end.getUTCMinutes())}`;
}

/** "3 Dec 2026" in Singapore time, for data-as-of stamps. */
export function dateStamp(iso: string): string {
  const d = sgt(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function isEvening(l: Lesson): boolean {
  return Number(l.startTime) >= 1800;
}
