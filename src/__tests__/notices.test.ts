import { SITE } from '../config';
import { dataNotice } from '../lib/notices';

const at = (sgt: string) => Date.parse(sgt);
const FETCHED = '2026-12-04T21:17:00.000Z'; // 05:17 on Sat 5 Dec 2026, Singapore time

describe('dataNotice', () => {
  it('says nothing while the snapshot is at most three days old', () => {
    expect(dataNotice(at('2026-12-05T06:00:00+08:00'), FETCHED)).toBeNull();
    expect(dataNotice(Date.parse(FETCHED) + 3 * 86_400_000, FETCHED)).toBeNull();
  });

  it('warns once the snapshot is more than three days old, with its date', () => {
    expect(SITE.staleAfterDays).toBe(3);
    expect(dataNotice(Date.parse(FETCHED) + 3 * 86_400_000 + 1, FETCHED)).toEqual({
      kind: 'stale',
      fetched: '5 Dec 2026',
    });
  });

  it('never reads a snapshot with no readable date as fresh', () => {
    expect(dataNotice(at('2026-12-05T06:00:00+08:00'), 'not a date')).toEqual({ kind: 'stale', fetched: null });
  });

  it('says the site is retired from the day after the last Semester 2 registration date, whatever the snapshot', () => {
    // The Add/Change Tutorial Class appeal closes at 18:00 on Tue 26 Jan 2027.
    expect(SITE.retiredFrom).toBe('2027-01-27');
    const fresh = '2027-01-26T15:59:00.000Z';
    expect(dataNotice(at('2027-01-26T23:59:59+08:00'), fresh)).toBeNull();
    expect(dataNotice(at('2027-01-27T00:00:00+08:00'), fresh)).toEqual({ kind: 'retired' });
    expect(dataNotice(at('2027-06-01T12:00:00+08:00'), FETCHED)).toEqual({ kind: 'retired' });
  });
});
