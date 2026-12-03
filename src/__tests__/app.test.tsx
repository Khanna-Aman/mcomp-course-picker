import { act, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../App';
import type { Catalogue } from '../lib/types';
import { refuseStorage } from '../setupTests';
import { course, lesson } from './fixtures';

/**
 * The shell around the pages: what the footer says about the saved plan, and
 * where focus goes when the route changes.
 */

const CATALOGUE: Catalogue = {
  acadYear: '2026/2027',
  generatedAt: '2026-12-03T06:50:19.132Z',
  source: 'test',
  courses: [{ ...course('XX5001', [lesson('Lecture', '1', 'Monday', '1830', '2030')]), title: 'Invented Course' }],
};

function go(hash: string) {
  act(() => {
    window.history.pushState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

async function showApp(hash = '#/planner') {
  window.history.replaceState(null, '', hash);
  render(<App />);
  await screen.findByRole('contentinfo');
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(CATALOGUE), { status: 200 })),
  );
});

describe('the footer', () => {
  it('says the plan stays in this browser when the browser keeps it', async () => {
    await showApp();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Your plan stays in this browser.');
  });

  it('dates the timetable and says nothing about reviews', async () => {
    await showApp();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('Timetables and exam dates: NUSMods, fetched');
    expect(footer).not.toHaveTextContent(/review/i);
  });

  it('says the plan lasts for this visit only when the browser refuses storage', async () => {
    refuseStorage();
    await showApp();
    const footer = screen.getByRole('contentinfo');
    expect(footer).not.toHaveTextContent('Your plan stays in this browser.');
    expect(footer).toHaveTextContent(
      'This browser is not letting the site save your plan or the courses you marked as taken, so they last until you close or reload this page.',
    );
  });

  it('says nothing about when the author is away', async () => {
    await showApp();
    expect(screen.getByRole('contentinfo')).not.toHaveTextContent(/away/i);
  });
});

describe('the site notice', () => {
  // Only the clock is faked; timers stay real so the page still loads.
  afterEach(() => vi.useRealTimers());
  const now = (sgt: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(sgt));
  };

  it('is absent while the snapshot is fresh', async () => {
    now('2026-12-04T10:00:00+08:00'); // the fixture snapshot is from 3 Dec 2026
    await showApp();
    expect(screen.queryByRole('note', { name: 'Site notice' })).not.toBeInTheDocument();
  });

  it('dates an old snapshot on every page and points to NUSMods', async () => {
    now('2026-12-07T10:00:00+08:00');
    await showApp('#/rules');
    const notice = screen.getByRole('note', { name: 'Site notice' });
    expect(notice).toHaveTextContent('The timetable snapshot is from 3 Dec 2026, more than 3 days ago.');
    expect(notice).toHaveTextContent('The daily refresh from NUSMods may have stopped.');
    expect(within(notice).getByRole('link', { name: 'NUSMods' })).toHaveAttribute('href', 'https://nusmods.com');
  });

  it('says the site is no longer updated once registration is over, in place of the snapshot warning', async () => {
    now('2027-01-27T00:00:00+08:00');
    await showApp();
    const notice = screen.getByRole('note', { name: 'Site notice' });
    expect(notice).toHaveTextContent(
      'This site is no longer updated. It was built for AY2026/27 Semester 2 course registration.',
    );
    expect(notice).not.toHaveTextContent(/snapshot/);
    expect(notice).not.toHaveTextContent(/official/i);
  });
});

describe('the Rules page', () => {
  it('says how each kind of statement was checked, and that some are comparisons or archived copies', async () => {
    await showApp('#/rules');
    await screen.findByRole('heading', { level: 2, name: 'Rules, with their sources' }, { timeout: 4000 });
    const lead = screen.getByText(/^These are not this site's rules\./).closest('p');
    expect(lead).toHaveTextContent(
      "Some quote an archived copy of an older page, or include this site's own comparison or check of its sources, and say so.",
    );
    // Dozens of statements include this site's own comparison or check: "a few" would undersell them.
    expect(lead).not.toHaveTextContent(/A few/);
    const method = screen.getByText(/statements and \d+ open questions\./);
    expect(method).toHaveTextContent(
      'Statements from pages this site could read were written from the source and then re-read against it in a second, independent pass.',
    );
    expect(method).toHaveTextContent('checked word for word against the saved page text instead.');
    expect(method).not.toHaveTextContent(/Every statement was written/);
  });

  it('puts the search before the list of sections, and says what the quote button does', async () => {
    await showApp('#/rules');
    const search = await screen.findByRole('searchbox', { name: 'Search the statements' }, { timeout: 4000 });
    const nav = screen.getByRole('navigation', { name: 'Rule sections' });
    expect(search.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText('Show quoted text').length).toBeGreaterThan(0);
    expect(screen.queryByText('Quoted text')).not.toBeInTheDocument();
  });

  it('keeps proper names as written in the "Show more" buttons', async () => {
    await showApp('#/rules');
    const more = await screen.findByRole(
      'button',
      { name: /^Show \d+ more in SoC schedule compared with NUSMods$/ },
      { timeout: 4000 },
    );
    expect(more).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more on / })).not.toBeInTheDocument();
  });
});

describe('the About page', () => {
  it('names each source link by the topic of the fact it goes to', async () => {
    await showApp('#/about');
    const links = await screen.findAllByRole('link', { name: /^Source and quoted text: / }, { timeout: 4000 });
    expect(links.length).toBeGreaterThan(1);
    const names = links.map((a) => a.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(links.length);
    expect(new Set(links.map((a) => a.getAttribute('href'))).size).toBe(links.length);
  });

  it('says reviews are on NUSMods and that this site does not read, count or summarise them', async () => {
    await showApp('#/about');
    const entry = screen.getByText('Reviews', { selector: 'dt' }).nextElementSibling as HTMLElement;
    expect(entry).toHaveTextContent(
      "Student reviews are on NUSMods, on each course's page. Each course card here links to that page. This site does not read, count or summarise reviews.",
    );
    expect(within(entry).getByRole('link', { name: 'NUSMods' })).toHaveAttribute('href', 'https://nusmods.com');
    // About reviews the page says only that and links to NUSMods: nothing describes the review section.
    await screen.findAllByRole('link', { name: /^Source and quoted text: / }, { timeout: 4000 });
    expect(within(entry).getAllByRole('link')).toHaveLength(1);
    expect(entry).not.toHaveTextContent(/monitor|professor|semester taken/i);
    expect(screen.queryByText(/summaries/i)).not.toBeInTheDocument();
  });

  it('says what the deploy really does when a refresh fails, and names every kind of rule source', async () => {
    await showApp('#/about');
    const timetable = screen.getByText('Timetables, exam dates, Units, requisite text', { selector: 'dt' })
      .nextElementSibling as HTMLElement;
    expect(timetable).toHaveTextContent(
      'If a refresh fails, it falls back to the snapshot saved with the code, which can be older, and the date above shows its age.',
    );
    expect(timetable).not.toHaveTextContent(/last good snapshot/);
    // The daily run is a GitHub schedule, and GitHub can turn it off.
    expect(timetable).toHaveTextContent(
      "The site rebuilds once a day. GitHub's documentation says that in a public repository, scheduled runs like this are turned off when there has been no repository activity for 60 days.",
    );
    expect(within(timetable).getByRole('link', { name: "GitHub's documentation" })).toHaveAttribute(
      'href',
      'https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow',
    );
    expect(timetable).toHaveTextContent('1 of them listed for Semester 2');
    expect(timetable).not.toHaveTextContent(/IT5xxx/);

    const rules = screen.getByText('Rules', { selector: 'dt' }).nextElementSibling as HTMLElement;
    expect(rules).toHaveTextContent('and NUSMods (its API and its code on GitHub)');
    expect(rules).toHaveTextContent(
      "A few statements quote an archived copy of an older School of Computing page, and some include this site's own comparison or check of its sources; each says so.",
    );
    expect(rules).not.toHaveTextContent(/a few include/);

    const groups = screen.getByText('Course groups', { selector: 'dt' }).nextElementSibling as HTMLElement;
    expect(groups).toHaveTextContent("this site's own sorting by course code, not a ruling");
  });

  it('says how each kind of stored data is removed, and everything a shared link holds', async () => {
    await showApp('#/about');
    const privacy = screen.getByRole('region', { name: 'Privacy' });
    expect(privacy).toHaveTextContent(
      "Your plan, the courses you mark as taken and the theme you pick stay in this browser's storage. Clearing the plan removes the plan, not the courses marked as taken; clearing the browser's site data removes all three.",
    );
    expect(privacy).toHaveTextContent(
      'Your answers on Find by topic are kept for this tab only. They go when you close the tab or press "Clear my answers".',
    );
    expect(privacy).toHaveTextContent(
      'course codes, chosen classes, lesson types left out of the check, and the days, times, weeks and labels of your other commitments',
    );
    expect(privacy).toHaveTextContent('It does not contain the courses you marked as taken.');
    expect(screen.getByRole('region', { name: 'Corrections' })).toHaveTextContent(
      'The footer of the site has a report link',
    );
    expect(screen.queryByText(/decided in CourseReg/)).not.toBeInTheDocument();
  });
});

describe('the Find by topic page', () => {
  const FIND = 'Find courses by topic and timing';

  it('is named for what it does in the navigation and opens at #/shortlist', async () => {
    await showApp('#/shortlist');
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: 'Find by topic' })).toHaveAttribute('href', '#/shortlist');
    // Neither old name: "Quiz" reads like a test, and a lone "Shortlist" like a list already saved.
    expect(within(nav).queryByText(/quiz|shortlist/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: FIND })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Your shortlist' })).toBeInTheDocument();
  });

  it('still opens from an old #/quiz link', async () => {
    await showApp('#/quiz');
    expect(screen.getByRole('heading', { level: 2, name: FIND })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: 'Find by topic' })).toHaveAttribute('aria-current', 'page');
    // The footer report names the page as the nav does, not by its address.
    const report = within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Report an error' });
    expect(new URL(report.getAttribute('href') ?? '').searchParams.get('title')).toBe(
      'Error on the Find by topic page',
    );
  });
});

describe('focus after a route change', () => {
  it('stays where it is on the first load', async () => {
    await showApp('#/shortlist');
    expect(document.activeElement).toBe(document.body);
  });

  it('moves to the new page heading after a link or Back', async () => {
    await showApp('#/planner');
    go('#/shortlist');
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Find courses by topic and timing' }),
      ),
    );
    go('#/about');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'About this site' })),
    );
    // Back, as the browser does it: the hash changes and the page before comes back.
    act(() => {
      window.history.replaceState(null, '', '#/planner');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: /Plan your Semester 2 timetable/ }),
      ),
    );
  });

  it('scrolls the heading into view on a new visit, and keeps the place the browser restores on Back', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await showApp('#/planner');
    go('#/shortlist');
    const quiz = screen.getByRole('heading', { level: 2, name: 'Find courses by topic and timing' });
    await waitFor(() => expect(document.activeElement).toBe(quiz));
    expect(focus.mock.contexts.at(-1)).toBe(quiz);
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: false }]);

    // A real Back: the browser returns to the entry it showed first and puts its scroll offset back.
    await act(async () => {
      const returned = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
      window.history.back();
      await returned;
    });
    const planner = screen.getByRole('heading', { level: 2, name: /Plan your Semester 2 timetable/ });
    await waitFor(() => expect(document.activeElement).toBe(planner));
    expect(focus.mock.contexts.at(-1)).toBe(planner);
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);

    // Forward returns to an entry shown before, too.
    await act(async () => {
      const returned = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
      window.history.forward();
      await returned;
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Find courses by topic and timing' }),
      ),
    );
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);
    focus.mockRestore();
  });

  it('leaves a link into a page to that page, which focuses its own target', async () => {
    await showApp('#/planner');
    go('#/courses/XX5001');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getAllByRole('heading', { level: 3, name: /^XX5001 / })[0]),
    );
    expect(document.activeElement).not.toBe(screen.getByRole('heading', { level: 2, name: 'Courses' }));
  });
});
