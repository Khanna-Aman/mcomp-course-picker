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
    // The page intro says the order; the box says how to use it, once.
    expect(
      screen.getByText(/^Add the Semester 2 courses you are weighing, then read the clash check/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find courses by topic and timing' })).toHaveAttribute(
      'href',
      '#/shortlist',
    );
    // The add box comes before the once-only taken section, so a small phone reaches it first.
    const taken = screen.getByRole('region', { name: 'Courses you have already taken' });
    expect(searchBox().compareDocumentPosition(taken) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(searchBox()).toHaveAttribute('placeholder', 'for example: IT5003 or data mining');
    expect(
      within(yourCourses()).getByText('Tap a match to add it, or use the arrow keys and Enter.'),
    ).toBeInTheDocument();
    expect(within(yourCourses()).queryByText(/Type a course code or part of a title/)).not.toBeInTheDocument();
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
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    // Exams are checked too, and the panel says so when none overlap, not only when one does.
    expect(
      within(status()).getByText('No overlap among the exam times NUSMods lists for this plan.'),
    ).toBeInTheDocument();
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
    const fits = within(screen.getByRole('region', { name: 'Other courses with no clash' }));
    fireEvent.click(fits.getByRole('checkbox', { name: 'Only courses with no clash' }));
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
      'The counts are arithmetic on the courses above. This site does not decide whether a plan is allowed. Courses from earlier semesters are in these counts only if you mark them under "Courses you have already taken".',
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
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    expect(
      within(yourCourses()).getByText(
        'The check picked class 2: Fri 1900 to 2000, every week. Choose a class above to check a different one.',
      ),
    ).toBeInTheDocument();

    const picker = screen.getByLabelText('FT5003 Tutorial');
    expect(within(picker).getAllByRole('option')[0]).toHaveTextContent('Let the check pick');
    await user.selectOptions(picker, 'Class 1: Thu 1900 to 2000, every week');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    expect(within(status()).getByText(/FT5003 Tutorial class 1, Thu 1900 to 2000/)).toBeInTheDocument();
    expect(within(status()).getByText(/Pinned classes were kept as you set them/)).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toContain('p=FT5003%7CTutorial%7C1');

    await user.selectOptions(picker, 'Let the check pick');
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001%2CFT5003');
  });

  it('removes a course and clears its clash', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5002');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove FT5002' }));
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    expect(within(yourCourses()).queryByText('Overlapping Seminar')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001');
  });

  it('lists a code that is not in the snapshot and lets the reader remove it', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,ZZ9999');
    expect(within(yourCourses()).getByText(/not in the NUSMods snapshot/)).toBeInTheDocument();
    expect(within(status()).getByText('No class clashes among the classes checked')).toBeInTheDocument();
    expect(within(status()).getByText('Not in the NUSMods snapshot, so not checked: ZZ9999.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove ZZ9999' }));
    expect(within(yourCourses()).queryByText(/not in the NUSMods snapshot/)).not.toBeInTheDocument();
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
  });

  it('says what the check cannot cover: no timetable, no Semester 2 class, a stale pin', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003,FT5004,FT5005&p=FT5003|Tutorial|9');
    const check = within(status());
    expect(check.getByText('No class clashes among the classes checked')).toBeInTheDocument();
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
    expect(within(status()).getByText('No class clashes among the classes checked')).toBeInTheDocument();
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
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();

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
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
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

  it('lists the other courses with no clash, hides what clashes by default, and adds from the list', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    const fits = within(screen.getByRole('region', { name: 'Other courses with no clash' }));
    expect(fits.getByText('1 of 3 courses have no clash.')).toBeInTheDocument();
    expect(fits.getByRole('checkbox', { name: 'Only courses with no clash' })).toBeChecked();
    expect(fits.getByText('Flexible Workshop')).toBeInTheDocument();
    expect(fits.queryByText('Overlapping Seminar')).not.toBeInTheDocument();

    await user.click(fits.getByRole('checkbox', { name: 'Only courses with no clash' }));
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

  it('calls a plan with an exam overlap free of class clashes, not of clashes', () => {
    const sameExam: Catalogue = {
      ...exams,
      courses: [
        ...exams.courses,
        named(
          course('CS4269', [lesson('Lecture', '1', 'Monday', '1830', '2030')], {
            examDate: '2027-04-28T09:00:00.000Z',
            examDuration: 120,
          }),
          'Same Exam Slot',
          { level: 4000 },
        ),
      ],
    };
    window.localStorage.setItem(PLAN_KEY, 'c=CS4218,CS4269');
    render(
      <StoreProvider catalogue={sameExam} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
    const check = within(status());
    expect(check.getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    expect(check.queryByText(/^No clashes/)).not.toBeInTheDocument();
    expect(check.getByText('1 exam overlap')).toBeInTheDocument();
    expect(check.queryByText(/No overlap among the exam times/)).not.toBeInTheDocument();
  });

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

describe('Planner, courses marked as taken', () => {
  const TAKEN_KEY = 'mcp-taken';
  /** A course NUSMods lists for both semesters. */
  function bothSemesters(code: string, lessons: Parameters<typeof course>[1]): Course {
    return {
      ...course(code, lessons),
      offerings: [course(code, lessons, {}, 1), course(code, lessons)].flatMap((c) => c.offerings),
    };
  }
  // Real codes with invented classes: the tick boxes list the IT50xx codes NUSMods lists for Semester 1.
  const record: Catalogue = {
    ...catalogue,
    courses: [
      named(course('IT5001', [lesson('Lecture', '1', 'Monday', '0900', '1100')], {}, 1), 'Software Fundamentals', {
        group: 'essential',
      }),
      named(bothSemesters('IT5003', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')]), 'Data Structures', {
        group: 'essential',
      }),
      named(course('IT5005', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')]), 'Artificial Intelligence', {
        group: 'essential',
      }),
      named(course('CS4218', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), 'Software Testing', {
        level: 4000,
      }),
      named(course('FT5006', [lesson('Lecture', '1', 'Friday', '1830', '2030')]), 'Friday Course'),
    ],
  };
  const takenSection = () => screen.getByRole('region', { name: 'Courses you have already taken' });
  const others = () => screen.getByRole('region', { name: 'Other courses with no clash' });
  const checks = () => screen.getByRole('region', { name: 'Your plan beside the published rules' });

  function renderRecord(saved: string, taken = '', query = '') {
    window.localStorage.clear();
    if (saved) window.localStorage.setItem(PLAN_KEY, saved);
    if (taken) window.localStorage.setItem(TAKEN_KEY, taken);
    return render(
      <StoreProvider catalogue={record} route={{ view: 'planner', param: null, query }}>
        <Planner />
      </StoreProvider>,
    );
  }

  it('marks IT50xx courses with tick boxes and keeps them apart from the plan and its link', async () => {
    const user = userEvent.setup();
    renderRecord('c=FT5006');
    const section = within(takenSection());
    expect(section.getByText('None marked')).toBeInTheDocument();
    // Folded at every width, so the grid of tick boxes never sits where the add box is expected.
    const fold = takenSection().querySelector('details') as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    await user.click(section.getByText('Mark what you took in an earlier semester'));
    expect(fold.open).toBe(true);
    // Only codes NUSMods lists for Semester 1: IT5005 here runs in Semester 2 only, so no one took it before.
    expect(section.getByRole('group', { name: 'IT50xx courses NUSMods lists for Semester 1' })).toBeInTheDocument();
    expect(section.queryByRole('checkbox', { name: 'IT5005 Artificial Intelligence' })).not.toBeInTheDocument();
    await user.click(section.getByRole('checkbox', { name: 'IT5001 Software Fundamentals' }));
    await user.click(section.getByRole('checkbox', { name: 'IT5003 Data Structures' }));

    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('IT5001,IT5003');
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5006');
    expect(section.getByText('2 marked')).toBeInTheDocument();
    expect(takenSection()).toHaveTextContent('Marked as taken: IT5001 and IT5003.');
    expect(section.getByText('IT5003 marked as taken.')).toBeInTheDocument();

    const share = within(screen.getByRole('region', { name: 'Share, print or reset' }));
    expect((share.getByLabelText('Link to this plan') as HTMLInputElement).value).not.toContain('IT500');
    // What the link holds, labels included, and what it does not.
    const note = share.getByText(/^Opening the link on another device/);
    expect(note).toHaveTextContent(
      'The link carries your courses, the classes you pinned, lessons left out of the check and your blocks with their labels, so anyone with the link can read them. It does not carry the courses you marked as taken. Apart from the link, the plan is saved only in this browser.',
    );
  });

  it('says the counts wait for a course in the plan, which is when they appear', () => {
    renderRecord('', 'IT5001');
    expect(takenSection()).toHaveTextContent(
      'Once your plan has a course, the counts beside the rules show them apart from it.',
    );
    expect(screen.queryByRole('region', { name: 'Your plan beside the published rules' })).not.toBeInTheDocument();
  });

  it('marks any other course from the search box, and removes it again', async () => {
    const user = userEvent.setup();
    renderRecord('c=FT5006');
    const section = within(takenSection());
    const box = section.getByRole('combobox', { name: 'Another course you have taken' });
    expect(box).toHaveAttribute('placeholder', 'for example: CS5228');
    await user.type(box, 'CS4218{Enter}');
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('CS4218');
    expect(section.getByText('CS4218 marked as taken.')).toBeInTheDocument();

    await user.click(section.getByRole('button', { name: 'Remove CS4218 from the courses marked as taken' }));
    expect(window.localStorage.getItem(TAKEN_KEY)).toBeNull();
    expect(section.getByRole('heading', { name: 'Courses you have already taken' })).toHaveFocus();
  });

  it('leaves taken courses out of the list of other courses, says how many, and shows them on request', async () => {
    const user = userEvent.setup();
    renderRecord('c=FT5006', 'IT5003,IT5005');
    const list = within(others());
    // Named, not counted: a course marked as taken with no Semester 2 class would make a count disagree with "2 marked".
    expect(
      list.getByText(/^Left out of this list because you marked them as taken: IT5003 and IT5005\./),
    ).toBeInTheDocument();
    expect(list.queryByText('Data Structures')).not.toBeInTheDocument();

    await user.click(list.getByRole('button', { name: 'Show them' }));
    expect(list.getByText('Data Structures')).toBeInTheDocument();
    // The filters still apply, so the line does not promise every marked course is on screen.
    expect(
      list.getByText(
        /^Courses you marked as taken are back in this list, each with a Taken badge, unless a filter below leaves them out\./,
      ),
    ).toBeInTheDocument();
    const row = list.getByText('Data Structures').closest('li') as HTMLElement;
    expect(row).toHaveTextContent('Marked as Taken');
    await user.click(list.getByRole('button', { name: 'Leave them out' }));
    expect(list.queryByText('Data Structures')).not.toBeInTheDocument();
  });

  it('says when a course marked as taken is also in the plan, and shows the quoted row, not a ruling', async () => {
    renderRecord('c=IT5003,FT5006', 'IT5001,IT5003');
    const region = checks();
    expect(region).toHaveTextContent('You marked IT5003 as taken and it is also in this plan.');
    // The fact file is its own chunk and can take a moment to arrive.
    await within(region).findAllByRole('link', { name: /^Source and quoted text: / }, { timeout: 4000 });
    const sentence = within(region).getByText(/as taken and it is also in this plan\./);
    const flag = sentence.closest('li') as HTMLElement;
    expect(within(flag).getByRole('link', { name: /^Source and quoted text: / })).toHaveAttribute(
      'href',
      '#/rules/pasted-faqs-no-retake-passed',
    );
    // The site's own words only say what was marked; the quoted row is the source's.
    expect(sentence).not.toHaveTextContent(/completed|passed|counts|remaining|left to do|you need/i);
  });

  it('splits the counts into taken, this plan and together, and keeps the workload row to the plan', async () => {
    renderRecord('c=IT5003,FT5006', 'IT5001,IT5003');
    const region = checks();
    expect(region).toHaveTextContent(
      'Marked as taken: 8 Units (2 courses). This plan: 8 Units (2 courses). Together: 12 Units (3 courses).',
    );
    expect(region).toHaveTextContent(
      'Units for a course marked as taken are the Units NUSMods lists for that code now. IT5003 is in both, so it is added once.',
    );
    expect(region).toHaveTextContent('This plan: 8 Units across 2 courses, as NUSMods lists them.');
    // IT5003 is marked as taken and in this plan, so "taken courses are not in this count" would be false here.
    expect(region).toHaveTextContent('Only the courses in this plan are in this count.');
    expect(region).not.toHaveTextContent('Courses marked as taken are not in this count.');
    expect(region).toHaveTextContent(
      'Courses with an IT50xx code. Marked as taken: 2 (IT5001 and IT5003). This plan: 1 (IT5003). Together: 2.',
    );
    expect(region).toHaveTextContent('The counts are arithmetic on this plan and on the courses you marked as taken.');

    // Beside the counts a reader may take as "minimum met" or "essentials done": each row's own scope line,
    // and the row that names which four essentials Annex A lists.
    await within(region).findAllByText('Scope and limits', {}, { timeout: 4000 });
    const facts = (factFile as unknown as FactFile).facts;
    const caveatOf = (id: string) => facts.find((f) => f.id === id)?.caveat ?? '';
    expect(caveatOf('electives-load-min-max')).not.toBe('');
    expect(region).toHaveTextContent(caveatOf('electives-load-min-max'));
    expect(region).toHaveTextContent(caveatOf('structure-six-essentials'));
    expect(
      within(region).getByRole('link', { name: 'Source and quoted text: Four chosen essentials' }),
    ).toHaveAttribute('href', '#/rules/structure-choose-four');
  });

  it('shows a taken code the snapshot does not hold as a code with no Units', () => {
    renderRecord('c=FT5006', 'IT5001,ZZ5999');
    expect(takenSection()).toHaveTextContent('ZZ5999 not in the NUSMods snapshot, so no Units are added.');
    expect(checks()).toHaveTextContent('ZZ5999: not in the NUSMods snapshot, so no Units are added.');
    expect(checks()).toHaveTextContent('Marked as taken: 4 Units (1 course).');
  });

  it('names a course marked as taken that NUSMods pairs with one in the plan, and a preclusion between them', () => {
    const preclusion = 'If undertaking a Graduate Degree Coursework THEN ( must not have completed 1 of CS4225 )';
    const paired: Catalogue = {
      ...record,
      courses: [
        ...record.courses,
        named(course('CS4225', [lesson('Lecture', '1', 'Thursday', '1830', '2030')], {}, 1), 'Big Data Systems', {
          level: 4000,
        }),
        named(course('CS5425', [lesson('Lecture', '1', 'Thursday', '1830', '2030')]), 'Big Data Systems', {
          aliases: ['CS4225'],
          preclusion,
        }),
        named(course('CS4221', [lesson('Lecture', '1', 'Friday', '1830', '2030')], {}, 1), 'Database Tuning', {
          level: 4000,
          aliases: ['CS5421'],
        }),
        named(course('CS5421', [lesson('Lecture', '1', 'Friday', '1830', '2030')]), 'Database Tuning'),
      ],
    };
    window.localStorage.setItem(PLAN_KEY, 'c=CS5425');
    // CS4221 and CS5421 are both only marked as taken: nothing to say about this plan.
    window.localStorage.setItem(TAKEN_KEY, 'CS4225,CS4221,CS5421');
    render(
      <StoreProvider catalogue={paired} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
    const region = checks();
    expect(region).toHaveTextContent(
      'You marked CS4225 as taken and CS5425 is in this plan. NUSMods lists one as another code for the other.',
    );
    expect(region).toHaveTextContent(
      `The preclusion text NUSMods lists for CS5425, which is in this plan, names CS4225, which you marked as taken: ${preclusion}`,
    );
    const flags = [...region.querySelectorAll('.pc-flag')].map((li) => li.textContent ?? '');
    expect(flags).toHaveLength(2);
    expect(flags.join(' ')).not.toMatch(/CS4221|CS5421/);
  });

  it('keeps the taken list when a plan arrives in a link, and when the plan is cleared', async () => {
    const user = userEvent.setup();
    renderRecord('c=FT5006', 'IT5001', 'c=IT5003');
    const banner = within(screen.getByRole('region', { name: 'The link you opened carries a different plan' }));
    expect(banner.getByText(/Courses you marked as taken stay as they are\./)).toBeInTheDocument();
    await user.click(banner.getByRole('button', { name: 'Use the plan from the link' }));
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('IT5001');

    const share = within(screen.getByRole('region', { name: 'Share, print or reset' }));
    await user.click(share.getByRole('button', { name: 'Clear my plan' }));
    expect(share.getByText(/Courses marked as taken stay marked\./)).toBeInTheDocument();
    await user.click(share.getByRole('button', { name: 'Yes, clear my plan' }));
    expect(window.localStorage.getItem(PLAN_KEY)).toBeNull();
    expect(window.localStorage.getItem(TAKEN_KEY)).toBe('IT5001');
  });

  it('badges a taken course in the plan and in the search matches', async () => {
    const user = userEvent.setup();
    renderRecord('c=IT5003', 'IT5003,IT5005');
    expect(within(yourCourses()).getByText('Data Structures').closest('li')).toHaveTextContent('Marked as Taken');
    await user.type(searchBox(), 'IT5005');
    expect(matches()[0]).toHaveTextContent('Marked as Taken');
  });
});
