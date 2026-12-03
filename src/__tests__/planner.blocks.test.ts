import { decodePlan, encodePlan } from '../lib/plan';
import type { BusyBlock } from '../lib/types';
import {
  BLOCK_DAYS,
  EMPTY_DRAFT,
  END_TIMES,
  MAX_BLOCKS,
  START_TIMES,
  describeBlock,
  draftWeeks,
  endAfter,
  nextBlockId,
  validateBlock,
} from '../views/planner/blocks';
import type { BlockDraft } from '../views/planner/blocks';

const draft = (patch: Partial<BlockDraft> = {}): BlockDraft => ({ ...EMPTY_DRAFT, ...patch });

function block(id: string): BusyBlock {
  return { id, label: 'Job', day: 'Tuesday', startTime: '1800', endTime: '2000', weeks: [1, 2] };
}

describe('the choices the block form offers', () => {
  it('offers Monday to Saturday', () => {
    expect(BLOCK_DAYS).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
  });

  it('offers times from 0800 to 2200 in 30-minute steps', () => {
    expect(START_TIMES[0]).toBe('0800');
    expect(START_TIMES[1]).toBe('0830');
    expect(START_TIMES[START_TIMES.length - 1]).toBe('2130');
    expect(END_TIMES[0]).toBe('0830');
    expect(END_TIMES[END_TIMES.length - 1]).toBe('2200');
    expect(START_TIMES).toHaveLength(28);
  });

  it('keeps the end after the start when the start moves', () => {
    expect(endAfter('1000', '1200')).toBe('1200');
    expect(endAfter('1900', '1800')).toBe('2000');
    expect(endAfter('2130', '2000')).toBe('2200');
  });
});

describe('draftWeeks', () => {
  it('reads the three ready-made choices', () => {
    expect(draftWeeks({ weeksChoice: 'all', customWeeks: '' })).toHaveLength(13);
    expect(draftWeeks({ weeksChoice: 'first-half', customWeeks: '' })).toEqual([1, 2, 3, 4, 5, 6]);
    expect(draftWeeks({ weeksChoice: 'second-half', customWeeks: '' })).toEqual([7, 8, 9, 10, 11, 12, 13]);
  });

  it('parses a typed list and ignores it unless "custom" is chosen', () => {
    expect(draftWeeks({ weeksChoice: 'custom', customWeeks: '1-6,8' })).toEqual([1, 2, 3, 4, 5, 6, 8]);
    expect(draftWeeks({ weeksChoice: 'all', customWeeks: '2' })).toHaveLength(13);
  });
});

describe('validateBlock', () => {
  it('builds a block with a clean label and a fresh id', () => {
    const checked = validateBlock(draft({ label: '  Part-time   job ', day: 'Tuesday' }), [block('block-1')]);
    expect(checked).toEqual({
      ok: true,
      block: {
        id: 'block-2',
        label: 'Part-time job',
        day: 'Tuesday',
        startTime: '1800',
        endTime: '2000',
        weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
      },
      dropped: [],
    });
  });

  it('calls a block with no label "Busy"', () => {
    const checked = validateBlock(draft(), []);
    expect(checked.ok && checked.block.label).toBe('Busy');
  });

  it('rejects an end that is not after the start', () => {
    expect(validateBlock(draft({ startTime: '1800', endTime: '1800' }), [])).toMatchObject({
      ok: false,
      field: 'time',
    });
    expect(validateBlock(draft({ startTime: '1900', endTime: '1830' }), [])).toMatchObject({
      ok: false,
      field: 'time',
    });
  });

  it('rejects times that are not on the lists', () => {
    expect(validateBlock(draft({ startTime: '0700' }), [])).toMatchObject({ ok: false, field: 'time' });
    expect(validateBlock(draft({ endTime: '2315' }), [])).toMatchObject({ ok: false, field: 'time' });
  });

  it('rejects custom weeks that name no teaching week, with a message', () => {
    for (const customWeeks of ['', 'abc', '0', '14-20', '6-1']) {
      const checked = validateBlock(draft({ weeksChoice: 'custom', customWeeks }), []);
      expect(checked).toMatchObject({ ok: false, field: 'weeks' });
      expect(checked.ok ? '' : checked.message).toMatch(/1-6,8/);
    }
  });

  it('accepts custom weeks, drops the ones outside 1 to 13 and says which', () => {
    const checked = validateBlock(draft({ weeksChoice: 'custom', customWeeks: '12-15, 2' }), []);
    expect(checked.ok && checked.block.weeks).toEqual([2, 12, 13]);
    expect(checked.ok && checked.dropped).toEqual(['14-15']);
  });

  it('rejects a label over 40 characters and a day outside Monday to Saturday', () => {
    expect(validateBlock(draft({ label: 'x'.repeat(41) }), [])).toMatchObject({ ok: false, field: 'label' });
    expect(validateBlock(draft({ label: 'x'.repeat(40) }), [])).toMatchObject({ ok: true });
    expect(validateBlock(draft({ day: 'Sunday' }), [])).toMatchObject({ ok: false, field: 'day' });
  });

  it('stops at eight blocks and says so', () => {
    const eight = Array.from({ length: MAX_BLOCKS }, (_, i) => block(`block-${i + 1}`));
    const checked = validateBlock(draft(), eight);
    expect(checked).toMatchObject({ ok: false, field: 'limit' });
    expect(checked.ok ? '' : checked.message).toMatch(/up to 8 blocks/);
  });

  it('makes blocks that survive the round trip through a link', () => {
    const checked = validateBlock(
      draft({ label: 'Lab | shift', day: 'Saturday', weeksChoice: 'custom', customWeeks: '1-6,8' }),
      [],
    );
    if (!checked.ok) throw new Error('expected a block');
    const plan = { courses: [], pinned: {}, skip: [], blocks: [checked.block] };
    expect(decodePlan(encodePlan(plan)).blocks).toEqual([checked.block]);
  });
});

describe('nextBlockId', () => {
  it('gives an id no block in the plan uses', () => {
    expect(nextBlockId([])).toBe('block-1');
    expect(nextBlockId([block('block-1'), block('block-2')])).toBe('block-3');
    expect(nextBlockId([block('block-1'), block('block-3')])).toBe('block-2');
    expect(nextBlockId([block('block-2')])).toBe('block-1');
  });
});

describe('describeBlock', () => {
  it('writes the day, the time and the weeks', () => {
    expect(describeBlock(block('b'))).toBe('Tue 1800 to 2000, weeks 1, 2');
    expect(describeBlock({ ...block('b'), weeks: [1, 2, 3, 4, 5, 6] })).toBe('Tue 1800 to 2000, weeks 1 to 6');
  });
});
