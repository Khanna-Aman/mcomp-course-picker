import { DAYS } from './types';
import type { Day } from './types';

/**
 * Semester 2, AY2026/27: the calendar date of each teaching week, and the
 * holidays that fall inside the teaching weeks.
 *
 * Every date here was read from the NUS academic calendar PDF
 * (nus.edu.sg/registrar/docs/default-source/calendar/ay2026-2027.pdf) and is
 * listed with its quote on the Rules page under the fact ids below, except
 * two, which are this site's own arithmetic (listed: false): the calendar does
 * not print the date of Chinese New Year eve, so the day before Chinese New
 * Year is worked out; and it marks Sunday 7 February 2027 with "The following
 * Monday will be a public holiday" without printing that Monday's date. NUSMods
 * numbers teaching weeks 1 to 13 and gives no dates, so this file is what turns
 * "week 8" into "Wed 10 Mar 2027".
 */

/** Rules-page fact ids that carry the sources for this file. */
export const CALENDAR_FACTS = {
  span: 'calendar-policy-teaching-weeks',
  weeks: 'sched-cal-week-mondays',
  recess: 'calendar-policy-recess-reading',
  holidays: 'calendar-policy-holidays-teaching',
  eve: 'sched-cal-cny-eve',
} as const;

/** The Monday of each teaching week, ISO date. Recess week sits between weeks 6 and 7. */
const WEEK_MONDAYS: Record<number, string> = {
  1: '2027-01-11',
  2: '2027-01-18',
  3: '2027-01-25',
  4: '2027-02-01',
  5: '2027-02-08',
  6: '2027-02-15',
  7: '2027-03-01',
  8: '2027-03-08',
  9: '2027-03-15',
  10: '2027-03-22',
  11: '2027-03-29',
  12: '2027-04-05',
  13: '2027-04-12',
};

export interface Holiday {
  /** ISO date. */
  date: string;
  name: string;
  /** What the calendar says happens to classes. */
  effect: string;
  /** False when the calendar does not print this date and the site worked it out itself. */
  listed: boolean;
  /** A shorter name for the small tag on a lesson in the week grid, when the name is too long for it. */
  tag?: string;
}

const NO_CLASSES =
  'The calendar says there are no classes on public holidays; instructors advise on any make-up class.';

export const HOLIDAYS: readonly Holiday[] = [
  {
    date: '2027-02-05',
    name: 'Day before Chinese New Year',
    effect:
      "The calendar says the official end time for classes is 14:00 when Chinese New Year eve falls on a weekday. It does not print the eve's date: this date is this site's own arithmetic.",
    listed: false,
    tag: 'Day before CNY',
  },
  { date: '2027-02-06', name: 'Chinese New Year', effect: NO_CLASSES, listed: true },
  {
    date: '2027-02-08',
    name: 'Public holiday, the Monday after Chinese New Year',
    effect:
      "The calendar says the Monday after Chinese New Year will be a public holiday, and that there are no classes on public holidays; instructors advise on any make-up class. It does not print the Monday's date: this date is this site's own arithmetic.",
    listed: false,
  },
  { date: '2027-03-10', name: 'Hari Raya Puasa', effect: NO_CLASSES, listed: true },
  {
    date: '2027-03-11',
    name: 'NUS Well-Being Day',
    // The calendar prints it in its Public Holidays panel, the panel whose note says there are no classes on public holidays.
    effect:
      'The calendar lists it under its Public Holidays heading and says there are no classes on public holidays; instructors advise on any make-up class.',
    listed: true,
  },
  { date: '2027-03-26', name: 'Good Friday', effect: NO_CLASSES, listed: true },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** ISO date of a weekday in a teaching week, or null for a week outside 1 to 13. Saturday and Sunday follow the Monday. */
export function dateOf(week: number, day: Day): string | null {
  const monday = WEEK_MONDAYS[week];
  if (!monday) return null;
  return isoDate(Date.parse(`${monday}T00:00:00Z`) + DAYS.indexOf(day) * DAY_MS);
}

/** "Wed 10 Mar 2027" for an ISO date. */
export function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  return `${weekday} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "11 Jan" for an ISO date. */
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Week 8, from Mon 8 Mar 2027". */
export function weekLabel(week: number): string {
  const monday = WEEK_MONDAYS[week];
  return monday ? `Week ${week}, from ${longDate(monday)}` : `Week ${week}`;
}

/** The holiday on one weekday of one teaching week, if the calendar lists one. */
export function holidayOn(week: number, day: Day): Holiday | null {
  const date = dateOf(week, day);
  return HOLIDAYS.find((h) => h.date === date) ?? null;
}

/** Every listed holiday that falls on a class day (Monday to Saturday) of a teaching week. */
export function holidaysIn(week: number): { day: Day; holiday: Holiday }[] {
  return DAYS.slice(0, 6)
    .map((day) => ({ day, holiday: holidayOn(week, day) }))
    .filter((x): x is { day: Day; holiday: Holiday } => x.holiday !== null);
}

/** True when recess week falls between two teaching weeks (after week 6). */
export function recessFollows(week: number): boolean {
  return week === 6;
}
