import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import factFile from '../data/facts.json';
import type { FactFile } from '../lib/facts';
import type { Catalogue, Course } from '../lib/types';
import { StoreProvider } from '../state/StoreProvider';
import { Planner } from '../views/Planner';
import { forget } from '../views/planner/viewMemory';
import { course, lesson } from './fixtures';

const PLAN_KEY = 'mcp-plan';

function named(base: Course, title: string, extra: Partial<Course> = {}): Course {
  return { ...base, title, ...extra };
}

const catalogue: Catalogue = {
  acadYear: '2026/2027',
  generatedAt: '2026-12-03T06:50:19.132Z',
  source: 'test fixture',
  courses: [
    named(course('FT5001', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), 'Thursday Lecture Course'),
    named(course('FT5002', [lesson('Lecture', '1', 'Thursday', '1900', '2100')]), 'Overlapping Seminar'),
    named(
      course('FT5003', [
        lesson('Tutorial', '1', 'Thursday', '1900', '2000'),
        lesson('Tutorial', '2', 'Friday', '1900', '2000'),
      ]),
      'Flexible Workshop',
      { units: 2, group: 'industry-readiness' },
    ),
    named(course('FT5004', []), 'Course Without A Timetable'),
    named(course('FT5005', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1), 'Semester One Only'),
  ],
};

function renderPlanner(saved = '', query = '') {
  window.localStorage.clear();
  if (saved) window.localStorage.setItem(PLAN_KEY, saved);
  return render(
    <StoreProvider catalogue={catalogue} route={{ view: 'planner', param: null, query }}>
      <Planner />
    </StoreProvider>,
  );
}

const status = () => screen.getByRole('region', { name: 'Clash check' });
const yourCourses = () => screen.getByRole('region', { name: 'Your courses' });
const searchBox = () => screen.getByRole('combobox', { name: 'Add a course' });
const matches = () => within(screen.getByRole('listbox')).getAllByRole('option');

async function addBySearch(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.clear(searchBox());
  await user.type(searchBox(), text);
  await user.keyboard('{Enter}');
}

// Each test starts with empty storage (src/setupTests.ts).
beforeEach(() => {
  // The week and the list filters are remembered between mounts; each test starts without them.
  forget();
});

describe('Planner', () => {
  it('starts empty and says what to do', () => {
    renderPlanner();
    expect(within(status()).getByText('Nothing chosen yet')).toBeInTheDocument();
    expect(
      within(yourCourses()).getByText(/Type a course code or part of a title in the box above/),
    ).toBeInTheDocument();
    expect(screen.getByText(/An empty plan clashes with nothing/)).toBeInTheDocument();
  });

  it('adds a course from the search box with the keyboard', async () => {
    const user = userEvent.setup();
    renderPlanner();
    await user.type(searchBox(), 'thursday');
    const options = matches();
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent('FT5001');
    expect(options[0]).toHaveTextContent('Thursday Lecture Course');
    await user.keyboard('{Enter}');

    expect(within(yourCourses()).getByText('Thursday Lecture Course')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('4 units across 1 course')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('FT5001 added to your plan.')).toBeInTheDocument();
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
    expect(searchBox()).toHaveValue('');
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001');
  });

  it('moves through the matches with the arrow keys and closes the list with Escape', async () => {
    const user = userEvent.setup();
    renderPlanner();
    await user.type(searchBox(), 'ft500');
    expect(matches()).toHaveLength(4);
    expect(matches()[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(matches()[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    // The first arrow key opens the list again on the same match; Enter then adds it.
    await user.keyboard('{ArrowDown}{Enter}');
    expect(within(yourCourses()).getByText('Overlapping Seminar')).toBeInTheDocument();
  });

  it('says so when a typed course has no Semester 2 class or is already chosen', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    await user.type(searchBox(), 'FT5005');
    expect(within(yourCourses()).getByText('NUSMods lists no Semester 2 class for FT5005.')).toBeInTheDocument();
    await user.clear(searchBox());
    await user.type(searchBox(), 'FT5001');
    expect(within(yourCourses()).getByText('FT5001: already in your plan.')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('says NUSMods lists two codes as one class, in the clash check and once in the list of what fits', () => {
    const twins: Catalogue = {
      ...catalogue,
      courses: [
        ...catalogue.courses,
        named(course('FT4246', [lesson('Lecture', '1', 'Monday', '1830', '2030')]), 'Shared Class', {
          aliases: ['FT5446'],
          level: 4000,
        }),
        named(course('FT5446', [lesson('Lecture', '1', 'Monday', '1830', '2030')]), 'Shared Class'),
      ],
    };
    window.localStorage.setItem(PLAN_KEY, 'c=FT4246');
    const first = render(
      <StoreProvider catalogue={twins} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
    const fits = within(screen.getByRole('region', { name: 'What still fits' }));
    fireEvent.click(fits.getByRole('checkbox', { name: 'Only show courses that fit' }));
    const row = fits.getByText('FT5446').closest('li') as HTMLElement;
    expect(row.textContent?.match(/NUSMods lists it as another code for FT4246/g)).toHaveLength(1);
    expect(row).not.toHaveTextContent('Clashes with');
    first.unmount();

    window.localStorage.setItem(PLAN_KEY, 'c=FT4246,FT5446');
    render(
      <StoreProvider catalogue={twins} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
    expect(
      within(status()).getByText(
        'FT4246 Lecture class 1, Mon 1830 to 2030 overlaps FT5446 Lecture class 1, Mon 1830 to 2030 in every week. NUSMods lists FT5446 as another code for FT4246.',
      ),
    ).toBeInTheDocument();
    // The plan checks say only what the NUSMods field says: another code, not "the same class".
    const checks = screen.getByRole('region', { name: 'Your plan beside the published rules' });
    expect(checks).toHaveTextContent(
      'FT4246 and FT5446 are both in this plan, and NUSMods lists one as another code for the other.',
    );
    expect(checks).not.toHaveTextContent(/same class/);
  });

  it('counts Units without ruling, names a course with no Semester 2 class, and labels quoted rows neutrally', async () => {
    renderPlanner('c=FT5001,FT5005');
    const region = await screen.findByRole('region', { name: 'Your plan beside the published rules' });
    expect(region).toHaveTextContent(
      'It only sees this Semester 2 plan: Units from earlier semesters are not in these counts.',
    );
    expect(region).toHaveTextContent(
      "8 Units across 2 courses, as NUSMods lists them, including FT5005, which NUSMods lists with no Semester 2 class. This site's snapshot holds no CP course, so neither CP5105 nor CP5106 is in this count.",
    );
    expect(region).not.toHaveTextContent(/add what you took before|A capstone course is not in this count/);
    // Some quoted rows are this site's own comparison, so the label never says a public page said them.
    await within(region).findAllByText('From the Rules page', {}, { timeout: 4000 });
    expect(region).not.toHaveTextContent(/A public page says/);
  });

  it('points the leave-out hint at the attendance row instead of advising', () => {
    renderPlanner('c=FT5001');
    const courses = within(yourCourses());
    expect(courses.getByText(/^The check ignores a lesson you leave out\./)).toBeInTheDocument();
    expect(courses.getByRole('link', { name: 'What a public page says about attendance' })).toHaveAttribute(
      'href',
      '#/rules/structure-attendance',
    );
    expect(courses.queryByText(/only when you have confirmed/)).not.toBeInTheDocument();
  });

  it('names each source link in the plan checks by its topic', async () => {
    renderPlanner('c=FT5001,FT5003');
    const checks = within(await screen.findByRole('region', { name: 'Your plan beside the published rules' }));
    // The fact file is its own chunk and can take a moment to arrive.
    const links = await checks.findAllByRole('link', { name: /^Source and quoted text: / }, { timeout: 4000 });
    expect(checks.getByRole('link', { name: 'Source and quoted text: Units per semester' })).toHaveAttribute(
      'href',
      '#/rules/electives-load-min-max',
    );
    // Links that go to different facts never share a name, and the visible words stay the start of the name.
    const byHref = new Map<string, string>();
    for (const a of links) byHref.set(a.getAttribute('href') ?? '', a.getAttribute('aria-label') ?? '');
    expect(links.length).toBeGreaterThan(1);
    expect(new Set(byHref.values()).size).toBe(byHref.size);
    for (const a of links) expect(a).toHaveTextContent(/^Source and quoted text$/);
  });

  it('reports a clash with both course codes and a calendar date', async () => {
    const user = userEvent.setup();
    renderPlanner();
    await addBySearch(user, 'FT5001');
    await addBySearch(user, 'FT5002');

    const check = within(status());
    expect(check.getByText('1 clash')).toBeInTheDocument();
    expect(
      check.getByText(
        'FT5001 Lecture class 1, Thu 1830 to 2030 overlaps FT5002 Lecture class 1, Thu 1900 to 2100 in every week.',
      ),
    ).toBeInTheDocument();
    expect(check.getByText('First on Thu 14 Jan 2027, in week 1.')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('8 units across 2 courses')).toBeInTheDocument();
  });

  it('changes the result when a class is pinned, and back when it is unpinned', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003');
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('Using class 2: Fri 1900 to 2000, every week.')).toBeInTheDocument();

    const picker = screen.getByLabelText('FT5003 Tutorial');
    expect(within(picker).getAllByRole('option')[0]).toHaveTextContent('Any class that fits');
    await user.selectOptions(picker, 'Class 1: Thu 1900 to 2000, every week');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    expect(within(status()).getByText(/FT5003 Tutorial class 1, Thu 1900 to 2000/)).toBeInTheDocument();
    expect(within(status()).getByText(/Pinned classes were kept as you set them/)).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toContain('p=FT5003%7CTutorial%7C1');

    await user.selectOptions(picker, 'Any class that fits');
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001%2CFT5003');
  });

  it('removes a course and clears its clash', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5002');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove FT5002' }));
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
    expect(within(yourCourses()).queryByText('Overlapping Seminar')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001');
  });

  it('lists a code that is not in the snapshot and lets the reader remove it', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,ZZ9999');
    expect(within(yourCourses()).getByText(/not in the NUSMods snapshot/)).toBeInTheDocument();
    expect(within(status()).getByText('No clashes among the classes checked')).toBeInTheDocument();
    expect(within(status()).getByText('Not in the NUSMods snapshot, so not checked: ZZ9999.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove ZZ9999' }));
    expect(within(yourCourses()).queryByText(/not in the NUSMods snapshot/)).not.toBeInTheDocument();
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
  });

  it('says what the check cannot cover: no timetable, no Semester 2 class, a stale pin', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003,FT5004,FT5005&p=FT5003|Tutorial|9');
    const check = within(status());
    expect(check.getByText('No clashes among the classes checked')).toBeInTheDocument();
    expect(check.getByText('NUSMods lists no Semester 2 class for FT5005. Not in the check.')).toBeInTheDocument();
    expect(check.getByText('No timetable on NUSMods for FT5004. The check cannot cover it.')).toBeInTheDocument();
    expect(check.getByText(/Your pin on FT5003 Tutorial, class 9, was ignored/)).toBeInTheDocument();

    await user.click(check.getByRole('button', { name: 'Remove the pin on FT5003 Tutorial' }));
    expect(within(status()).queryByText(/was ignored/)).not.toBeInTheDocument();
  });

  it('leaves a lesson out of the check when asked, and says so', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5002');
    await user.click(screen.getByRole('checkbox', { name: /Leave this out of the clash check\s*: FT5002 Lecture/ }));
    expect(within(yourCourses()).getByText('Left out. The check ignores this lesson.')).toBeInTheDocument();
    expect(within(status()).getByText('No clashes among the classes checked')).toBeInTheDocument();
    expect(within(status()).getByText('Left out at your request: FT5002 Lecture.')).toBeInTheDocument();
  });

  it('adds and removes a busy block, and rejects weeks that name no teaching week', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    const blocks = within(screen.getByRole('region', { name: 'Other commitments' }));
    await user.type(blocks.getByLabelText('Label'), 'Job');
    await user.selectOptions(blocks.getByLabelText('Day'), 'Thursday');
    await user.selectOptions(blocks.getByLabelText('Weeks'), 'Other weeks');
    await user.type(blocks.getByLabelText('Which weeks'), 'none');
    await user.click(blocks.getByRole('button', { name: 'Add block' }));
    expect(blocks.getByText(/No teaching week from 1 to 13 could be read from that entry/)).toBeInTheDocument();
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();

    // A range written high to low names teaching weeks but is not read, and the message does not deny they are weeks.
    await user.clear(blocks.getByLabelText('Which weeks'));
    await user.type(blocks.getByLabelText('Which weeks'), '5-3');
    await user.click(blocks.getByRole('button', { name: 'Add block' }));
    expect(blocks.getByText(/No teaching week from 1 to 13 could be read from that entry/)).toBeInTheDocument();
    expect(blocks.queryByText(/in that entry/)).not.toBeInTheDocument();

    await user.clear(blocks.getByLabelText('Which weeks'));
    await user.type(blocks.getByLabelText('Which weeks'), '1-2');
    await user.click(blocks.getByRole('button', { name: 'Add block' }));
    expect(blocks.getByText('Thu 1800 to 2000, weeks 1, 2')).toBeInTheDocument();
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    expect(
      within(status()).getByText(/Your block "Job", Thu 1800 to 2000 overlaps FT5001 Lecture class 1/),
    ).toBeInTheDocument();

    await user.click(blocks.getByRole('button', { name: /Remove the block Job/ }));
    expect(within(status()).getByText('No clashes: every class can be attended')).toBeInTheDocument();
  });

  it('says which typed weeks were left out as not read as teaching weeks', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    const blocks = within(screen.getByRole('region', { name: 'Other commitments' }));
    await user.selectOptions(blocks.getByLabelText('Weeks'), 'Other weeks');
    await user.type(blocks.getByLabelText('Which weeks'), '0-14');
    await user.click(blocks.getByRole('button', { name: 'Add block' }));
    expect(
      blocks.getByText(
        'Added "Busy": Mon 1800 to 2000, every week. Not read as teaching weeks 1 to 13, so left out: 0, 14.',
      ),
    ).toBeInTheDocument();
  });

  it('never calls a range written high to low "not teaching weeks"', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    const blocks = within(screen.getByRole('region', { name: 'Other commitments' }));
    await user.selectOptions(blocks.getByLabelText('Weeks'), 'Other weeks');
    await user.type(blocks.getByLabelText('Which weeks'), '1, 5-3');
    await user.click(blocks.getByRole('button', { name: 'Add block' }));
    expect(
      blocks.getByText('Added "Busy": Mon 1800 to 2000, week 1. Not read as teaching weeks 1 to 13, so left out: 5-3.'),
    ).toBeInTheDocument();
    expect(blocks.queryByText(/as not teaching weeks/)).not.toBeInTheDocument();
  });

  it('shows the chosen week and marks the lessons that clash in it', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5002');
    const week = within(screen.getByRole('region', { name: 'Week view' }));
    expect(week.getByText('Week 1, from Mon 11 Jan 2027')).toBeInTheDocument();
    expect(week.getByRole('button', { name: 'Week 1 clash' })).toHaveAttribute('aria-pressed', 'true');
    // The grid and the agenda both draw the two lessons; CSS shows one of them.
    expect(week.getAllByText('Clash')).toHaveLength(4);

    await user.click(week.getByRole('button', { name: 'Week 10 clash' }));
    expect(week.getByText('Week 10, from Mon 22 Mar 2027')).toBeInTheDocument();
    expect(week.getAllByText('Good Friday').length).toBeGreaterThan(0);
    expect(week.getAllByRole('listitem').map((li) => li.textContent)).toContain(
      'FT5001 Lecture class 1: Thu 1830 to 2030, every week',
    );
  });

  it('lists what still fits, hides what clashes by default, and adds from the list', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    const fits = within(screen.getByRole('region', { name: 'What still fits' }));
    expect(fits.getByText('1 of 3 courses fit.')).toBeInTheDocument();
    expect(fits.getByRole('checkbox', { name: 'Only show courses that fit' })).toBeChecked();
    expect(fits.getByText('Flexible Workshop')).toBeInTheDocument();
    expect(fits.queryByText('Overlapping Seminar')).not.toBeInTheDocument();

    await user.click(fits.getByRole('checkbox', { name: 'Only show courses that fit' }));
    expect(fits.getByText('Clashes with FT5001 on Thu (every week)')).toBeInTheDocument();
    expect(fits.getByText('No timetable on NUSMods')).toBeInTheDocument();

    await user.click(fits.getByRole('button', { name: 'Add FT5003 to your plan' }));
    expect(within(yourCourses()).getByText('Flexible Workshop')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('6 units across 2 courses')).toBeInTheDocument();
    expect(fits.queryByRole('button', { name: 'Add FT5003 to your plan' })).not.toBeInTheDocument();
  });

  it('offers a plan that arrives in a link without replacing the saved one', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001', 'c=FT5002,FT5003');
    const banner = within(screen.getByRole('region', { name: 'The link you opened carries a different plan' }));
    expect(banner.getByText('FT5002')).toBeInTheDocument();
    expect(banner.getByText('FT5003')).toBeInTheDocument();
    expect(within(yourCourses()).getByText('Thursday Lecture Course')).toBeInTheDocument();

    await user.click(banner.getByRole('button', { name: 'Use the plan from the link' }));
    expect(
      screen.queryByRole('region', { name: 'The link you opened carries a different plan' }),
    ).not.toBeInTheDocument();
    expect(within(yourCourses()).getByText('Overlapping Seminar')).toBeInTheDocument();
    expect(within(yourCourses()).queryByText('Thursday Lecture Course')).not.toBeInTheDocument();
  });

  it('keeps the saved plan when the reader says so', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001', 'c=FT5002');
    await user.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByRole('button', { name: 'Keep mine' })).not.toBeInTheDocument();
    expect(within(yourCourses()).getByText('Thursday Lecture Course')).toBeInTheDocument();
  });

  it('shows a link that carries the plan and copies it', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003&p=FT5003|Tutorial|2');
    const share = within(screen.getByRole('region', { name: 'Share, print or reset' }));
    const link = share.getByLabelText('Link to this plan');
    expect(link).toHaveAttribute('readonly');
    expect((link as HTMLInputElement).value).toBe(
      `${window.location.origin}${window.location.pathname}#/planner?c=FT5001%2CFT5003&p=FT5003%7CTutorial%7C2`,
    );
    await user.click(share.getByRole('button', { name: 'Copy a link to this plan' }));
    expect(await share.findByText('Link copied.')).toBeInTheDocument();
    expect(await window.navigator.clipboard.readText()).toBe((link as HTMLInputElement).value);
  });

  it('falls back to the visible link when the clipboard is not available', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    Object.defineProperty(window.navigator, 'clipboard', { value: undefined, configurable: true });
    const share = within(screen.getByRole('region', { name: 'Share, print or reset' }));
    await user.click(share.getByRole('button', { name: 'Copy a link to this plan' }));
    expect(await share.findByText(/This browser did not allow copying/)).toBeInTheDocument();
    expect(share.getByLabelText('Link to this plan')).toHaveFocus();
  });

  it('clears the plan only after an inline confirmation', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5002');
    const share = within(screen.getByRole('region', { name: 'Share, print or reset' }));
    await user.click(share.getByRole('button', { name: 'Clear my plan' }));
    expect(share.getByText(/Clear 2 courses from this browser/)).toBeInTheDocument();
    expect(share.getByRole('button', { name: 'Keep my plan' })).toHaveFocus();

    await user.click(share.getByRole('button', { name: 'Keep my plan' }));
    expect(within(yourCourses()).getByText('Overlapping Seminar')).toBeInTheDocument();

    await user.click(share.getByRole('button', { name: 'Clear my plan' }));
    await user.click(share.getByRole('button', { name: 'Yes, clear my plan' }));
    expect(within(status()).getByText('Nothing chosen yet')).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBeNull();
    expect(share.getByText('Plan cleared.')).toBeInTheDocument();
  });
});

describe('Planner, exam-date rows and lists of codes', () => {
  // Real codes with invented classes. The exam instants are the ones the NUSMods snapshot lists.
  const exams: Catalogue = {
    ...catalogue,
    courses: [
      named(
        course('IT5002', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')], {
          examDate: '2027-05-03T09:00:00.000Z',
          examDuration: 120,
        }),
        'Computer Systems and Applications',
        { group: 'essential' },
      ),
      named(
        course('CS4218', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')], {
          examDate: '2027-04-28T09:00:00.000Z',
          examDuration: 120,
        }),
        'Software Testing',
        { level: 4000 },
      ),
      named(course('CS4243', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), 'Computer Vision', { level: 4000 }),
      named(course('CS4248', [lesson('Lecture', '1', 'Friday', '1830', '2030')]), 'Language Processing', {
        level: 4000,
      }),
      named(course('FT5005', [lesson('Lecture', '1', 'Monday', '1000', '1200')], {}, 1), 'Semester One Only'),
      named(course('FT5006', [lesson('Lecture', '1', 'Monday', '1400', '1600')], {}, 1), 'Also Semester One'),
    ],
  };
  const row = (factFile as FactFile).facts.find((f) => f.id === 'sched-it5002-exam-date');

  function renderExams(saved: string) {
    window.localStorage.clear();
    window.localStorage.setItem(PLAN_KEY, saved);
    return render(
      <StoreProvider catalogue={exams} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
  }

  it('shows the IT5002 exam-date row in the clash check, and still compares NUSMods dates only', async () => {
    renderExams('c=IT5002,CS4218');
    const check = within(status());
    const link = await check.findByRole(
      'link',
      { name: 'Source and quoted text: IT5002 exam date' },
      { timeout: 4000 },
    );
    expect(link).toHaveAttribute('href', '#/rules/sched-it5002-exam-date');
    expect(row).toBeDefined();
    expect(link.closest('p')).toHaveTextContent(`From the Rules page ${row?.statement} Source and quoted text`);
    // The SoC date would put both exams at 1700 on 28 Apr 2027; the check does not compute against it.
    expect(check.queryByText(/exam overlap/)).not.toBeInTheDocument();
    expect(within(yourCourses()).queryByText(/exam overlap/)).not.toBeInTheDocument();
    // So the limits say which date the check used.
    expect(
      check.getByText(
        "The exam check uses the NUSMods exam date only, for IT5002 too. The statement above shows another source's date.",
      ),
    ).toBeInTheDocument();
  });

  it('shows no exam-date row when no course in the plan has one', async () => {
    renderExams('c=CS4218');
    // The plan checks load the same fact file, so once their rows are in, any exam-date row would be too.
    await within(screen.getByRole('region', { name: 'Your plan beside the published rules' })).findAllByText(
      'From the Rules page',
      {},
      { timeout: 4000 },
    );
    expect(within(status()).queryByText('From the Rules page')).not.toBeInTheDocument();
  });

  it('joins two or more codes in the plan checks with "and"', () => {
    renderExams('c=CS4218,CS4243,CS4248,FT5005,FT5006');
    const checks = screen.getByRole('region', { name: 'Your plan beside the published rules' });
    expect(checks).toHaveTextContent('3 level-4000 electives (CS4218, CS4243 and CS4248) in this plan.');
    expect(checks).toHaveTextContent('including FT5005 and FT5006, which NUSMods lists with no Semester 2 class.');
  });
});
