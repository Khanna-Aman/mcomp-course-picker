import factFile from '../data/facts.json';
import {
  CALENDAR_FACTS,
  dateOf,
  HOLIDAYS,
  holidayOn,
  holidaysIn,
  longDate,
  recessFollows,
  shortDate,
  weekLabel,
} from '../lib/calendar';
import type { FactFile } from '../lib/facts';

describe('Semester 2 AY2026/27 calendar', () => {
  it('starts week 1 on Monday 11 January 2027 and week 13 on Monday 12 April 2027', () => {
    expect(dateOf(1, 'Monday')).toBe('2027-01-11');
    expect(dateOf(13, 'Monday')).toBe('2027-04-12');
    expect(dateOf(13, 'Friday')).toBe('2027-04-16');
  });

  it('skips recess week between weeks 6 and 7', () => {
    expect(dateOf(6, 'Friday')).toBe('2027-02-19');
    expect(dateOf(7, 'Monday')).toBe('2027-03-01');
    expect(recessFollows(6)).toBe(true);
    expect(recessFollows(7)).toBe(false);
  });

  it('puts every teaching week on a Monday, seven days apart except across recess', () => {
    for (let week = 1; week <= 13; week += 1) {
      const monday = dateOf(week, 'Monday') as string;
      expect(new Date(`${monday}T00:00:00Z`).getUTCDay()).toBe(1);
      if (week > 1) {
        const gap = (Date.parse(monday) - Date.parse(dateOf(week - 1, 'Monday') as string)) / 86_400_000;
        expect(gap).toBe(week === 7 ? 14 : 7);
      }
    }
  });

  it('counts a Saturday in the week of the Monday before it', () => {
    expect(dateOf(4, 'Saturday')).toBe('2027-02-06');
  });

  it('answers null outside weeks 1 to 13', () => {
    expect(dateOf(0, 'Monday')).toBeNull();
    expect(dateOf(14, 'Monday')).toBeNull();
    expect(weekLabel(14)).toBe('Week 14');
  });

  it('formats dates in words', () => {
    expect(longDate('2027-03-10')).toBe('Wed 10 Mar 2027');
    expect(shortDate('2027-01-11')).toBe('11 Jan');
    expect(weekLabel(8)).toBe('Week 8, from Mon 8 Mar 2027');
  });

  it('finds the holidays the calendar lists inside teaching weeks', () => {
    expect(holidayOn(8, 'Wednesday')?.name).toBe('Hari Raya Puasa');
    expect(holidayOn(8, 'Thursday')?.name).toBe('NUS Well-Being Day');
    expect(holidayOn(10, 'Friday')?.name).toBe('Good Friday');
    expect(holidayOn(5, 'Monday')?.name).toBe('Public holiday, the Monday after Chinese New Year');
    expect(holidayOn(4, 'Friday')?.name).toBe('Day before Chinese New Year');
    expect(holidayOn(4, 'Saturday')?.name).toBe('Chinese New Year');
    expect(holidayOn(1, 'Monday')).toBeNull();
    expect(holidaysIn(8).map((h) => h.day)).toEqual(['Wednesday', 'Thursday']);
    expect(holidaysIn(2)).toEqual([]);
  });

  it('never calls the day before Chinese New Year the eve, and marks it as this site arithmetic', () => {
    // The calendar gives an end time for classes on the eve but prints no date for it.
    const before = holidayOn(4, 'Friday');
    expect(before?.listed).toBe(false);
    expect(before?.name).not.toMatch(/eve/i);
    expect(before?.effect).toMatch(/does not print the eve's date: this date is this site's own arithmetic/);
  });

  it('marks the Monday after Chinese New Year as this site arithmetic: the calendar prints no date for it', () => {
    // The calendar prints only "* The following Monday will be a public holiday." against Sun 7 Feb 2027.
    const monday = holidayOn(5, 'Monday');
    expect(monday?.date).toBe('2027-02-08');
    expect(monday?.listed).toBe(false);
    expect(monday?.effect).toMatch(/does not print the Monday's date: this date is this site's own arithmetic/);
    const arithmetic = new Set(['2027-02-05', '2027-02-08']);
    for (const h of HOLIDAYS) expect(h.listed, h.name).toBe(!arithmetic.has(h.date));
  });

  it('says of NUS Well-Being Day only what the calendar prints, and gives no advice', () => {
    const wellBeing = holidayOn(8, 'Thursday');
    expect(wellBeing?.effect).toBe(
      'The calendar lists it under its Public Holidays heading and says there are no classes on public holidays; instructors advise on any make-up class.',
    );
    // No quoted source carries "University holiday", and nothing suggests classes run that day.
    expect(wellBeing?.effect).not.toMatch(/University holiday|classes (may )?run|does not say/i);
    for (const h of HOLIDAYS) expect(h.effect, h.name).not.toMatch(/\bask\b/i);
  });

  it('rests the Well-Being Day line on the quotes of the holidays row', () => {
    const row = (factFile as FactFile).facts.find((f) => f.id === CALENDAR_FACTS.holidays);
    const panel = row?.sources.filter((s) => /Public Holidays panel/.test(s.locator)) ?? [];
    expect(panel.some((s) => s.quote.includes('(h) NUS Well-Being Day 11 Mar 2027 (Thu)'))).toBe(true);
    expect(panel.some((s) => s.quote.includes('There will be no classes on public holidays.'))).toBe(true);
  });

  it('lists every holiday on the weekday it claims, inside a teaching week', () => {
    const teachingDates = new Set<string>();
    for (let week = 1; week <= 13; week += 1) {
      for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const) {
        teachingDates.add(dateOf(week, day) as string);
      }
    }
    for (const h of HOLIDAYS) expect(teachingDates.has(h.date), h.name).toBe(true);
  });
});
