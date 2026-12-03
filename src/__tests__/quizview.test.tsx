import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import cardFile from '../data/cards.json';
import { TOPICS } from '../lib/cards';
import type { CardFile, Topic } from '../lib/cards';
import { POINTS } from '../lib/quiz';
import type { Catalogue, Course } from '../lib/types';
import { refuseStorage } from '../setupTests';
import { StoreProvider } from '../state/StoreProvider';
import { Quiz } from '../views/Quiz';
import { forget } from '../views/planner/viewMemory';
import { course, lesson } from './fixtures';

/**
 * The page is rendered over a small catalogue. CS5242, CS4248 and CS5228 are
 * real codes, so their topics come from the site's own cards.json; the test
 * reads the expected topic from that file instead of repeating it here.
 */
const CARDS = (cardFile as CardFile).cards;
const topicsOf = (code: string): Topic[] => CARDS.find((c) => c.code === code)?.topics ?? [];
const MAIN_OF_CS5242 = topicsOf('CS5242')[0];
const MAIN_OF_CS4248 = topicsOf('CS4248')[0];

const cs5242: Course = {
  ...course('CS5242', [lesson('Lecture', '1', 'Monday', '1830', '2030')]),
  title: 'Neural Networks and Deep Learning',
};
const cs4248: Course = {
  ...course('CS4248', [lesson('Lecture', '1', 'Wednesday', '1000', '1200')]),
  title: 'Natural Language Processing',
  level: 4000,
};
const cs5228: Course = {
  ...course('CS5228', [lesson('Lecture', '1', 'Monday', '1900', '2100')]),
  title: 'Knowledge Discovery and Data Mining',
};
const noCard = course('QQ5001', [lesson('Lecture', '1', 'Friday', '0900', '1100')]);
const sem1Only = course('QQ5002', [lesson('Lecture', '1', 'Friday', '0900', '1100')], {}, 1);

function catalogue(courses: Course[]): Catalogue {
  return { acadYear: '2026-2027', generatedAt: '2026-12-03T02:00:00.000Z', source: 'test', courses };
}

function show(courses: Course[] = [noCard, cs5228, cs4248, cs5242, sem1Only]) {
  const view = render(
    <StoreProvider catalogue={catalogue(courses)} route={{ view: 'shortlist', param: null, query: '' }}>
      <Quiz />
    </StoreProvider>,
  );
  return { ...view, user: userEvent.setup() };
}

/** The course codes of the ranked rows, top to bottom. */
function rowCodes(): string[] {
  return screen.queryAllByRole('heading', { level: 4 }).map((h) => (h.textContent ?? '').split(' ')[0]);
}

function row(code: string): HTMLElement {
  const heading = screen.getAllByRole('heading', { level: 4 }).find((h) => h.textContent?.startsWith(code));
  const item = heading?.closest('li');
  if (!item) throw new Error(`no row for ${code}`);
  return item;
}

// Each test starts with empty local and session storage (src/setupTests.ts), and with no remembered "Show them".
beforeEach(() => {
  forget();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Quiz page', () => {
  it('uses fixture codes whose cards have the topics the tests rely on', () => {
    expect(MAIN_OF_CS5242).toBeDefined();
    expect(MAIN_OF_CS4248).toBeDefined();
    expect(MAIN_OF_CS4248).not.toBe(MAIN_OF_CS5242);
    expect(topicsOf('CS5228')).not.toContain(MAIN_OF_CS5242);
  });

  it('shows a prompt and no list before any answer', () => {
    show();
    expect(screen.getByRole('heading', { level: 2, name: 'Find courses by topic and timing' })).toBeInTheDocument();
    expect(
      screen.getByText(/^Answer up to four questions and get a ranked shortlist, with the reason for every point\./),
    ).toBeInTheDocument();
    expect(screen.getByText(/Answer at least one question and your shortlist appears here/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show my shortlist' })).toBeInTheDocument();
    expect(screen.queryByText(/best match first/)).not.toBeInTheDocument();
    expect(rowCodes()).toEqual([]);
  });

  it('ranks a course first when its main topic is ticked, and says why', async () => {
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));

    expect(rowCodes()[0]).toBe('CS5242');
    const top = within(row('CS5242'));
    expect(top.getByText(`${TOPICS[MAIN_OF_CS5242]} (main topic)`)).toBeInTheDocument();
    expect(top.getByText(`+${POINTS.mainTopic}`)).toBeInTheDocument();
    expect(row('CS5242')).toHaveTextContent(`${POINTS.mainTopic} points`);
    expect(top.getByText('Matched')).toBeInTheDocument();

    const summary = screen.getByText(/best match first/);
    // The count is of this site's snapshot, not of every course NUSMods lists for the semester.
    expect(summary).toHaveTextContent(
      `4 Semester 2 courses in this site's snapshot of NUSMods, best match first. Most points possible with your answers: ${POINTS.mainTopic}.`,
    );
    expect(summary).not.toHaveTextContent(/that NUSMods lists for Semester/);
    expect(summary.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.getByText(/they share a position and are listed in course-code order/)).toBeInTheDocument();
  });

  it('lists what a course missed and what the site has no data for', async () => {
    const noTimetable = course('QQ5003', []);
    const { user } = show([noCard, cs5242, noTimetable]);
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));
    await user.click(screen.getByRole('radio', { name: 'Evening' }));

    const other = within(row('QQ5001'));
    expect(other.getByText('Missed')).toBeInTheDocument();
    expect(other.getByText('None of your topics')).toBeInTheDocument();
    expect(other.getByText('Every lecture starts before 1800')).toBeInTheDocument();
    expect(other.queryByText('No data')).not.toBeInTheDocument();
    expect(row('QQ5001')).toHaveTextContent('0 points');

    const unknown = within(row('QQ5003'));
    expect(unknown.getByText('No data')).toBeInTheDocument();
    expect(unknown.getByText('No timetable on NUSMods')).toBeInTheDocument();
    for (const code of ['QQ5001', 'CS5242', 'QQ5003']) expect(row(code)).not.toHaveTextContent(/review/i);
  });

  it('builds the points table from POINTS', () => {
    show();
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    const keys = Object.keys(POINTS) as (keyof typeof POINTS)[];
    expect(rows).toHaveLength(keys.length);
    rows.forEach((tr, i) => {
      const n = POINTS[keys[i]];
      const cells = within(tr).getAllByRole('cell');
      expect(cells[1].textContent).toMatch(new RegExp(`^${n} points?( each)?$`));
    });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
    expect(within(table).getAllByRole('rowheader')).toHaveLength(keys.length);
  });

  it('leaves out level-4000 courses when the filter is ticked', async () => {
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS4248] }));
    expect(rowCodes()[0]).toBe('CS4248');
    expect(rowCodes()).toHaveLength(4);

    await user.click(screen.getByRole('checkbox', { name: 'Leave out level-4000 courses' }));
    expect(rowCodes()).not.toContain('CS4248');
    expect(rowCodes()).toHaveLength(3);
    expect(screen.getByText(/best match first/)).toHaveTextContent('1 level-4000 course is left out.');
  });

  it('does not rank anything from the filter alone', async () => {
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: 'Leave out level-4000 courses' }));
    expect(screen.getByText(/The level-4000 filter alone does not rank anything/)).toBeInTheDocument();
    expect(rowCodes()).toEqual([]);
  });

  it('clears every answer and forgets the stored copy', async () => {
    const { user } = show();
    const topic = screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] });
    await user.click(topic);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    await user.click(screen.getByRole('checkbox', { name: 'Friday' }));
    expect(window.sessionStorage.getItem('mcp-quiz')).toContain(MAIN_OF_CS5242);
    expect(rowCodes().length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Clear my answers' }));
    expect(topic).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Evening' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Friday' })).not.toBeChecked();
    expect(screen.getByText(/Answer at least one question/)).toBeInTheDocument();
    expect(rowCodes()).toEqual([]);
    expect(window.sessionStorage.getItem('mcp-quiz')).toBeNull();
  });

  it('restores answers kept in this tab and ignores a damaged record', () => {
    window.sessionStorage.setItem(
      'mcp-quiz',
      JSON.stringify({
        topics: [MAIN_OF_CS5242],
        time: 'evening',
        exam: 'any',
        freeDays: [],
        level5000Only: false,
      }),
    );
    const first = show();
    expect(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Evening' })).toBeChecked();
    expect(rowCodes()[0]).toBe('CS5242');
    first.unmount();

    window.sessionStorage.setItem('mcp-quiz', '{"topics":"everything"}');
    show();
    expect(screen.getByText(/Answer at least one question/)).toBeInTheDocument();
  });

  it('says so plainly when no course scores a point', async () => {
    const { user } = show([noCard]);
    // The only course has a Friday morning lecture and no card.
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(screen.getByText(/No course scores a point with your answers/)).toBeInTheDocument();
    expect(row('QQ5001')).toHaveTextContent('0 points');
  });

  it('adds a course to the plan and then shows how the others fit beside it', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(screen.queryByText('Your plan')).not.toBeInTheDocument();
    expect(screen.getByText(/Your plan is empty/)).toBeInTheDocument();

    await user.click(within(row('CS5242')).getByRole('button', { name: /Add to plan/ }));
    expect(within(row('CS5242')).getByRole('button', { name: /Remove from plan/ })).toBeInTheDocument();
    expect(within(row('CS5242')).getByText('In your plan')).toBeInTheDocument();
    expect(screen.getByText('CS5242 added to your plan.')).toBeInTheDocument();
    // CS5228 meets Monday 1900 to 2100 in the fixture, across the CS5242 lecture.
    expect(within(row('CS5228')).getByText(/^Clashes with CS5242 on Mon/)).toBeInTheDocument();
    expect(within(row('QQ5001')).getByText('No clash with your plan')).toBeInTheDocument();
    expect(window.localStorage.getItem('mcp-plan')).toContain('CS5242');

    await user.click(within(row('CS5242')).getByRole('button', { name: /Remove from plan/ }));
    expect(screen.getByText('CS5242 removed from your plan.')).toBeInTheDocument();
    expect(screen.queryByText('In your plan')).not.toBeInTheDocument();
  });

  it('tells the reader about plan codes the snapshot does not have', async () => {
    window.localStorage.setItem('mcp-plan', 'c=ZZ9999,CS5242');
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Daytime' }));
    expect(screen.getByText(/Your plan holds ZZ9999, which is not in this site's snapshot/)).toBeInTheDocument();
  });

  it('stops offering to add courses when the plan is full', async () => {
    const many = Array.from({ length: 13 }, (_, i) =>
      course(`QQ50${String(i + 10)}`, [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]),
    );
    window.localStorage.setItem(
      'mcp-plan',
      `c=${many
        .slice(0, 12)
        .map((c) => c.code)
        .join(',')}`,
    );
    const { user } = show(many);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(screen.getByText(/Your plan holds 12 courses, the most this site keeps/)).toBeInTheDocument();
    expect(within(row('QQ5022')).getByRole('button', { name: /Add to plan/ })).toBeDisabled();
    expect(within(row('QQ5010')).getByRole('button', { name: /Remove from plan/ })).toBeEnabled();
  });

  it('shows the first 15 rows, then all of them on request', async () => {
    const many = Array.from({ length: 18 }, (_, i) =>
      course(`QQ50${String(i + 10)}`, [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]),
    );
    const { user } = show(many);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(rowCodes()).toHaveLength(15);
    expect(screen.getByText('Showing 15 of 18.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show all 18' }));
    expect(rowCodes()).toHaveLength(18);
    expect(rowCodes()).toEqual([...rowCodes()].sort());
    expect(document.activeElement).toBe(row('QQ5025'));

    await user.click(screen.getByRole('button', { name: 'Show the first 15 only' }));
    expect(rowCodes()).toHaveLength(15);
  });

  it('links each row to its course card and the page to the rules', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(within(row('CS5242')).getByRole('link', { name: /Course card/ })).toHaveAttribute(
      'href',
      '#/courses/CS5242',
    );
    expect(within(row('CS5242')).getByRole('link', { name: 'Report an error' })).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Rules page' })) {
      expect(link).toHaveAttribute('href', '#/rules');
    }
  });

  it('moves focus to the points explanation from the introduction', async () => {
    const { user } = show();
    await user.click(screen.getByRole('link', { name: 'How the points work' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'How the points work' }));
  });

  it('never shows a percent sign, a dash that is not a hyphen, or an exclamation mark', async () => {
    const { user, container } = show();
    expect(container.textContent).not.toContain('%');

    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    await user.click(screen.getByRole('radio', { name: 'Prefer no final exam listed' }));
    await user.click(screen.getByRole('checkbox', { name: 'Monday' }));
    await user.click(within(row('CS5242')).getByRole('button', { name: /Add to plan/ }));

    const text = container.textContent ?? '';
    expect(text).not.toContain('%');
    // An en dash, an em dash or an exclamation mark, written as character codes so this file holds none.
    for (const banned of [String.fromCharCode(0x2013), String.fromCharCode(0x2014), '!']) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toMatch(/recommended/i);
  });
});

describe('Quiz page, faults found in review', () => {
  it('says how many courses the filter leaves, out of how many are offered', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    await user.click(screen.getByRole('checkbox', { name: 'Leave out level-4000 courses' }));
    const summary = screen.getByText(/best match first/);
    expect(summary).toHaveTextContent(
      "3 of the 4 Semester 2 courses in this site's snapshot of NUSMods, best match first.",
    );
    expect(summary).toHaveTextContent('1 level-4000 course is left out.');
    expect(summary).not.toHaveTextContent(/^3 courses offered/);
  });

  it('tells the reader when the browser will not keep the answers', async () => {
    // Put in place of the real storage: a spy on Storage.prototype does not reach it on every runtime.
    refuseStorage('sessionStorage');
    expect(() => window.sessionStorage.setItem('mcp-quiz', 'x')).toThrow();
    const { user } = show();
    // Nothing to keep yet, so nothing to warn about.
    expect(screen.queryByText(/did not let the site keep your answers/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(screen.getByText(/did not let the site keep your answers/)).toHaveTextContent(
      'They last until you reload or leave this page.',
    );
    expect(rowCodes().length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Clear my answers' }));
    expect(screen.queryByText(/did not let the site keep your answers/)).not.toBeInTheDocument();
  });

  it('says nothing about storage when the answers are kept', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(window.sessionStorage.getItem('mcp-quiz')).toContain('evening');
    expect(screen.queryByText(/did not let the site keep your answers/)).not.toBeInTheDocument();
    expect(screen.queryByText(/not letting the site save your plan/)).not.toBeInTheDocument();
  });

  it('says above the Add to plan buttons when the browser will not keep the plan', async () => {
    refuseStorage();
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(
      screen.getByText(
        'This browser is not letting the site save your plan, so it lasts until you close or reload this page.',
      ),
    ).toBeInTheDocument();
    await user.click(within(row('CS5242')).getByRole('button', { name: /Add to plan/ }));
    expect(within(row('CS5242')).getByText('In your plan')).toBeInTheDocument();
  });

  it('asks nothing about reviews, and says plainly that the site does not read them', () => {
    show();
    for (const gone of ['Workload', 'Team project', 'Coding or theory']) {
      expect(screen.queryByRole('group', { name: new RegExp(gone) })).not.toBeInTheDocument();
    }
    for (const option of ['Light', 'Moderate', 'Heavy', 'Want one', 'Want none', 'Coding-heavy', 'Theory-heavy']) {
      expect(screen.queryByRole('radio', { name: option })).not.toBeInTheDocument();
    }
    const how = screen.getByRole('heading', { name: 'How the points work' }).closest('section') as HTMLElement;
    expect(how).toHaveTextContent('Student reviews play no part. This site does not read or summarise them.');
    expect(within(how).getByRole('link', { name: 'NUSMods' })).toHaveAttribute('href', 'https://nusmods.com');
    expect(within(screen.getByRole('table')).queryByText(/review/i)).not.toBeInTheDocument();
  });

  it('names each question so the number does not run into the words', () => {
    show();
    const numbered = screen.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent ?? '');
    expect(numbered).toEqual([
      '1 Topics you want',
      '2 When lectures should be',
      '3 Final exam',
      '4 Days to keep free of class',
      'Filter',
    ]);
    expect(screen.getByRole('group', { name: '1 Topics you want' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '4 Days to keep free of class' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Filter' })).toBeInTheDocument();
  });

  it('keeps a space between the points and the reason they are for', async () => {
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));
    const reason = within(row('CS5242')).getByText(`${TOPICS[MAIN_OF_CS5242]} (main topic)`).closest('li');
    expect(reason?.textContent).toBe(`+${POINTS.mainTopic} ${TOPICS[MAIN_OF_CS5242]} (main topic)`);
  });

  it('keeps its lists as lists although they are drawn without bullets', async () => {
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));
    const ranked = screen.getAllByRole('list').filter((l) => l.classList.contains('qz-list'));
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toHaveAttribute('role', 'list');
    const inner = within(row('CS5242')).getAllByRole('list');
    expect(inner.length).toBeGreaterThan(0);
    for (const list of inner) expect(list).toHaveAttribute('role', 'list');
  });

  it('says how a free day is judged, as the scoring does it, and states no degree rule beside the filter', () => {
    show();
    expect(
      screen.getByText(/A course scores if its classes can be picked so none falls on a day you tick\./),
    ).toBeInTheDocument();
    expect(screen.queryByText(/A day counts as free only if/)).not.toBeInTheDocument();
    const filter = screen.getByRole('group', { name: 'Filter' });
    expect(filter).toHaveTextContent('This site keeps degree rules on the Rules page, not here.');
    expect(filter).not.toHaveTextContent(/covers how level-4000 courses count/);
  });

  it('applies two changes made in the same moment, not only the last one', () => {
    show();
    const evening = screen.getByRole('radio', { name: 'Evening' });
    const friday = screen.getByRole('checkbox', { name: 'Friday' });
    // Both clicks land before React renders again.
    act(() => {
      evening.click();
      friday.click();
    });
    expect(evening).toBeChecked();
    expect(friday).toBeChecked();
    expect(window.sessionStorage.getItem('mcp-quiz')).toContain('"time":"evening"');
    expect(window.sessionStorage.getItem('mcp-quiz')).toContain('"freeDays":["Friday"]');
  });

  it('announces what the plan holds after two clicks in the same moment', () => {
    window.sessionStorage.setItem(
      'mcp-quiz',
      JSON.stringify({
        topics: [],
        time: 'evening',
        exam: 'any',
        freeDays: [],
        level5000Only: false,
      }),
    );
    show();
    const button = within(row('CS5242')).getByRole('button', { name: /Add to plan/ });
    act(() => {
      button.click();
      button.click();
    });
    // Added and removed again: the plan does not hold it, and the announcement agrees with the button.
    expect(within(row('CS5242')).getByRole('button', { name: /Add to plan/ })).toBeInTheDocument();
    expect(screen.getByText('CS5242 removed from your plan.')).toBeInTheDocument();
    expect(screen.queryByText('CS5242 added to your plan.')).not.toBeInTheDocument();
  });

  it('says so when the snapshot holds no course for the semester', async () => {
    const { user } = show([sem1Only]);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(
      screen.getByText(
        "NUSMods lists no Semester 2 class for any course in this site's snapshot, so there is nothing to rank.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/best match first/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Untick the level-4000 filter/)).not.toBeInTheDocument();
    expect(rowCodes()).toEqual([]);
  });

  it('points at the filter when the filter has emptied the list', async () => {
    const { user } = show([cs4248]);
    await user.click(screen.getByRole('radio', { name: 'Daytime' }));
    await user.click(screen.getByRole('checkbox', { name: 'Leave out level-4000 courses' }));
    expect(screen.getByText('No course is left on the list. Untick the level-4000 filter.')).toBeInTheDocument();
    expect(screen.queryByText(/best match first/)).not.toBeInTheDocument();
  });

  it('says so when no course has a topic to tick', () => {
    show([noCard]);
    expect(
      screen.getByText('No course on the list has a topic tag, so there is no topic to tick.'),
    ).toBeInTheDocument();
  });

  it('marks a fit line that rests on assumed weeks, on that row only', async () => {
    const dated = course('QQ5003', [
      lesson('Lecture', '1', 'Monday', '1900', '2100', { start: '2027-01-11', end: '2027-04-16' }),
    ]);
    window.localStorage.setItem('mcp-plan', 'c=CS5242');
    const { user } = show([cs5242, cs5228, dated, noCard]);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));

    expect(within(row('QQ5003')).getByText(/^Clashes with CS5242 on Mon/)).toBeInTheDocument();
    expect(within(row('QQ5003')).getByText(/every week was assumed: this may overstate a clash/)).toBeInTheDocument();
    expect(within(row('CS5228')).queryByText(/every week was assumed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/A lesson in your plan has no week list on NUSMods/)).not.toBeInTheDocument();
  });

  it('leaves courses marked as taken out of the ranking, names them, and shows them on request', async () => {
    // QQ5002 is marked too but has no Semester 2 class, so it is not one of the courses left out.
    window.localStorage.setItem('mcp-taken', 'CS5242,QQ5002');
    const { user } = show();
    await user.click(screen.getByRole('checkbox', { name: TOPICS[MAIN_OF_CS5242] }));
    expect(rowCodes()).not.toContain('CS5242');
    expect(screen.getByText(/^Left out because you marked it as taken: CS5242\./)).toBeInTheDocument();
    expect(screen.getByText(/best match first/)).toHaveTextContent(
      "3 of the 4 Semester 2 courses in this site's snapshot of NUSMods, best match first.",
    );
    const pointsOf = (code: string) => row(code).querySelector('.qz-points-n')?.textContent;
    const before = pointsOf('CS5228');

    await user.click(screen.getByRole('button', { name: 'Show them' }));
    expect(rowCodes()[0]).toBe('CS5242');
    expect(row('CS5242')).toHaveTextContent('Marked as Taken');
    expect(
      screen.getByText(/^Courses you marked as taken are ranked too, each with a Taken badge\./),
    ).toBeInTheDocument();
    // Leaving a course out takes it off the list; it changes no other course's points.
    expect(pointsOf('CS5228')).toBe(before);

    await user.click(screen.getByRole('button', { name: 'Leave them out' }));
    expect(rowCodes()).not.toContain('CS5242');
    expect(window.localStorage.getItem('mcp-taken')).toBe('CS5242,QQ5002');
  });

  it('says the level-4000 filter can still leave a taken course out after "Show them"', async () => {
    window.localStorage.setItem('mcp-taken', 'CS4248,CS5242');
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    await user.click(screen.getByRole('checkbox', { name: 'Leave out level-4000 courses' }));
    await user.click(screen.getByRole('button', { name: 'Show them' }));
    expect(rowCodes()).toContain('CS5242');
    expect(rowCodes()).not.toContain('CS4248');
    expect(
      screen.getByText(
        /^Courses you marked as taken are ranked too, each with a Taken badge, unless the level-4000 filter leaves them out\./,
      ),
    ).toBeInTheDocument();
  });

  it('remembers "Show them" after a visit to another page, as the Planner does', async () => {
    window.localStorage.setItem('mcp-taken', 'CS5242');
    const first = show();
    await first.user.click(screen.getByRole('radio', { name: 'Evening' }));
    await first.user.click(screen.getByRole('button', { name: 'Show them' }));
    first.unmount();

    show();
    expect(rowCodes()).toContain('CS5242');
    expect(screen.getByRole('button', { name: 'Leave them out' })).toBeInTheDocument();
  });

  it('gives courses with the same points the same position', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    const positions = screen
      .getAllByRole('heading', { level: 4 })
      .map((h) => [(h.textContent ?? '').split(' ')[0], h.closest('li')?.querySelector('.qz-pos')?.textContent]);
    const pointsOf = (code: string) => Number(row(code).querySelector('.qz-points-n')?.textContent);
    // Every pair of rows: the same points give the same position, more points a smaller one.
    for (const [a, pa] of positions) {
      for (const [b, pb] of positions) {
        if (!a || !b || a === b) continue;
        const [na, nb] = [pointsOf(a), pointsOf(b)];
        if (na === nb) expect(pa).toBe(pb);
      }
    }
    const tiedRows = positions.filter(([, p]) => /tied/.test(p ?? ''));
    expect(tiedRows.length).toBeGreaterThan(1);
    expect(positions[0]?.[1]).toMatch(/^Position 1/);
  });

  it('says nothing about taken courses when none is marked', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    expect(screen.queryByText(/marked as taken\./)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show them' })).not.toBeInTheDocument();
  });

  it('shows the topic tags on each row, main topic first', async () => {
    const { user } = show();
    await user.click(screen.getByRole('radio', { name: 'Evening' }));
    const tags = row('CS5242').querySelectorAll('.qz-topic');
    expect(tags[0]).toHaveTextContent(`Main topic: ${TOPICS[MAIN_OF_CS5242]}`);
    expect(tags).toHaveLength(topicsOf('CS5242').filter((t) => t in TOPICS).length);
    expect(row('QQ5001').querySelectorAll('.qz-topic')).toHaveLength(0);
  });

  it('names the final-exam answer and says where taken courses are marked', () => {
    show();
    expect(screen.getByRole('radio', { name: 'Prefer no final exam listed' })).toBeInTheDocument();
    const filter = screen.getByRole('group', { name: 'Filter' });
    expect(filter).toHaveTextContent(
      'Courses you mark as taken in the Planner are left out too, unless you ask to see them.',
    );
    expect(within(filter).getByRole('link', { name: 'Planner' })).toHaveAttribute('href', '#/planner');
  });

  it('says it once above the list when the plan itself rests on assumed weeks', async () => {
    const dated = course('QQ5003', [
      lesson('Lecture', '1', 'Monday', '1900', '2100', { start: '2027-01-11', end: '2027-04-16' }),
    ]);
    window.localStorage.setItem('mcp-plan', 'c=QQ5003');
    const { user } = show([cs5242, cs5228, dated, noCard]);
    await user.click(screen.getByRole('radio', { name: 'Evening' }));

    expect(screen.getAllByText(/A lesson in your plan has no week list on NUSMods/)).toHaveLength(1);
    expect(within(row('CS5242')).getByText(/^Clashes with QQ5003 on Mon/)).toBeInTheDocument();
    expect(screen.queryByText(/every week was assumed: this may overstate a clash/)).not.toBeInTheDocument();
  });
});
