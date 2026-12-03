import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Catalogue, Course, Day } from '../lib/types';
import { refuseStorage } from '../setupTests';
import { StoreProvider } from '../state/StoreProvider';
import { Planner } from '../views/Planner';
import { forget } from '../views/planner/viewMemory';
import { course, lesson } from './fixtures';

/**
 * One test per fault found when the Planner was driven in a real browser:
 * focus dropped after an action, a double click acting twice, sentences that
 * claimed more than the data supports, and states that stayed silent.
 */

// The plan checks under the status panel load the fact file on their own schedule; these tests are not about them.
vi.mock('../hooks/useFacts', () => ({ useFacts: () => ({ status: 'loading' }) }));

const PLAN_KEY = 'mcp-plan';

function named(base: Course, title: string, extra: Partial<Course> = {}): Course {
  return { ...base, title, ...extra };
}

const DAY_ORDER: Day[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Thirteen courses that never clash: one more than a plan can hold. */
const many: Course[] = Array.from({ length: 13 }, (_, i) =>
  named(
    course(`MX60${String(i + 1).padStart(2, '0')}`, [
      lesson(
        'Lecture',
        '1',
        DAY_ORDER[i % 6],
        i < 6 ? '0800' : i < 12 ? '1000' : '1200',
        i < 6 ? '1000' : i < 12 ? '1200' : '1400',
      ),
    ]),
    `Filler Course ${i + 1}`,
  ),
);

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
    ),
    named(course('FT5006', [lesson('Lecture', '1', 'Friday', '1400', '1600')]), 'Friday Afternoon Course'),
    // Two codes with one title, as NUSMods has for a class listed at two levels.
    named(course('FT4007', [lesson('Lecture', '1', 'Tuesday', '1400', '1600')]), 'Twin Title', { level: 4000 }),
    named(course('FT5007', [lesson('Lecture', '1', 'Tuesday', '1400', '1600')]), 'Twin Title'),
    // Classes fit beside FT5001, but both exams start at the same time.
    named(
      course('FT5008', [lesson('Lecture', '1', 'Monday', '1830', '2030')], {
        examDate: '2027-04-27T09:00:00.000Z',
        examDuration: 120,
      }),
      'Exam Twin A',
    ),
    named(
      course('FT5009', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')], {
        examDate: '2027-04-27T09:00:00.000Z',
        examDuration: 120,
      }),
      'Exam Twin B',
    ),
    ...many,
  ],
};

function renderPlanner(saved = '', query = '') {
  if (saved) window.localStorage.setItem(PLAN_KEY, saved);
  return render(
    <StoreProvider catalogue={catalogue} route={{ view: 'planner', param: null, query }}>
      <Planner />
    </StoreProvider>,
  );
}

const status = () => screen.getByRole('region', { name: 'Clash check' });
const yourCourses = () => screen.getByRole('region', { name: 'Your courses' });
const whatFits = () => screen.getByRole('region', { name: 'Other courses with no clash' });
const share = () => screen.getByRole('region', { name: 'Share, print or reset' });
const searchBox = () => screen.getByRole('combobox', { name: 'Add a course' });

// Each test starts with empty storage (src/setupTests.ts).
beforeEach(() => {
  forget();
});

describe('focus is never dropped', () => {
  it('stays in the search box when the twelfth course is added, and the box says why it adds no more', async () => {
    const user = userEvent.setup();
    renderPlanner(
      `c=${many
        .slice(0, 11)
        .map((c) => c.code)
        .join(',')}`,
    );
    await user.type(searchBox(), 'MX6012');
    await user.keyboard('{Enter}');

    expect(within(yourCourses()).getByText('48 units across 12 courses')).toBeInTheDocument();
    expect(searchBox()).toHaveFocus();
    expect(searchBox()).not.toBeDisabled();
    expect(searchBox()).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(yourCourses()).getByText(
        'MX6012 added to your plan. This planner holds up to 12 courses. Remove one to add another.',
      ),
    ).toBeInTheDocument();

    await user.keyboard('MX6013{Enter}');
    expect(searchBox()).toHaveValue('');
    expect(window.localStorage.getItem(PLAN_KEY)).not.toContain('MX6013');
    for (const button of within(whatFits()).getAllByRole('button', { name: /^Add / })) expect(button).toBeDisabled();
  });

  it('moves to the section heading when the eighth block takes the form away', async () => {
    const user = userEvent.setup();
    const seven = Array.from({ length: 7 }, (_, i) => `b=Monday|0800|0900|${i + 1}|Shift ${i + 1}`).join('&');
    renderPlanner(seven);
    const blocks = screen.getByRole('region', { name: 'Other commitments' });
    await user.click(within(blocks).getByRole('button', { name: 'Add block' }));

    expect(
      within(blocks).getByText('This planner holds up to 8 blocks. Remove one to add another.'),
    ).toBeInTheDocument();
    expect(within(blocks).queryByRole('button', { name: 'Add block' })).not.toBeInTheDocument();
    expect(within(blocks).getByRole('heading', { name: 'Other commitments' })).toHaveFocus();
  });

  it('moves to the page heading and says what happened when the reader answers the banner', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001', 'c=FT5002');
    await user.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    expect(screen.getByText('Your own plan was kept. The plan from the link was not used.')).toBeInTheDocument();
  });

  it('does the same when the plan from the link is taken', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001', 'c=FT5002');
    await user.click(screen.getByRole('button', { name: 'Use the plan from the link' }));
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    expect(screen.getByText('The plan from the link is now your plan.')).toBeInTheDocument();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5002');
  });

  it('keeps the focus in the row or the section when an ignored pin is removed', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003&p=FT5003|Tutorial|9');
    await user.click(within(yourCourses()).getByRole('button', { name: 'Remove the pin on FT5003 Tutorial' }));
    expect(
      screen.getByRole('checkbox', { name: /Leave this out of the clash check\s*: FT5003 Tutorial/ }),
    ).toHaveFocus();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001%2CFT5003');
  });

  it('moves to the clash check heading when the pin is removed from the list of limits', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003&p=FT5003|Tutorial|9');
    await user.click(within(status()).getByRole('button', { name: 'Remove the pin on FT5003 Tutorial' }));
    expect(within(status()).getByRole('heading', { name: 'Clash check' })).toHaveFocus();
    expect(within(status()).queryByText(/was ignored/)).not.toBeInTheDocument();
  });
});

describe('a double click acts once', () => {
  // In a browser the row below slides under the pointer, so the second click of a
  // double click lands on a live button. jsdom has no layout: the tests send that
  // second click (detail 2) straight to the button it would have reached.
  it('removes one course, not the one that slides under the pointer', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5006&b=Monday|0900|1000|1|Gym&b=Monday|1000|1100|1|Shift');
    await user.click(screen.getByRole('button', { name: 'Remove FT5001' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove FT5006' }), { detail: 2 });
    expect(window.localStorage.getItem(PLAN_KEY)).toContain('c=FT5006');

    await user.click(screen.getByRole('button', { name: /^Remove the block Gym/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Remove the block Shift/ }), { detail: 2 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5006&b=Monday%7C1000%7C1100%7C1%7CShift');

    // A single click on the same buttons still works.
    fireEvent.click(screen.getByRole('button', { name: 'Remove FT5006' }), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: /^Remove the block Shift/ }), { detail: 1 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBeNull();
  });

  it('removes one unknown code', () => {
    renderPlanner('c=ZZ9999,ZZ9998');
    fireEvent.click(screen.getByRole('button', { name: 'Remove ZZ9999' }), { detail: 2 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=ZZ9999%2CZZ9998');
    fireEvent.click(screen.getByRole('button', { name: 'Remove ZZ9999' }), { detail: 1 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=ZZ9998');
  });

  it('adds one course from the list', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    await user.click(within(whatFits()).getByRole('button', { name: 'Add FT5006 to your plan' }));
    fireEvent.click(within(whatFits()).getByRole('button', { name: 'Add FT5007 to your plan' }), { detail: 2 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001%2CFT5006');
    fireEvent.click(within(whatFits()).getByRole('button', { name: 'Add FT5007 to your plan' }), { detail: 1 });
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001%2CFT5006%2CFT5007');
  });

  it('still answers the keyboard every time', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5006');
    screen.getByRole('button', { name: 'Remove FT5001' }).focus();
    await user.keyboard('{Enter}');
    screen.getByRole('button', { name: 'Remove FT5006' }).focus();
    await user.keyboard('{Enter}');
    expect(window.localStorage.getItem(PLAN_KEY)).toBeNull();
  });
});

describe('sentences that say only what the data says', () => {
  it('counts courses that "add no new clash" when the plan already clashes, and does not call them a fit', () => {
    renderPlanner('c=FT5001,FT5002');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    expect(within(whatFits()).getByText(/^\d+ of \d+ courses add no new clash\.$/)).toBeInTheDocument();
    expect(within(whatFits()).queryByText(/courses have no clash\./)).not.toBeInTheDocument();
  });

  it('says the list covers the site snapshot, not every course on NUSMods', () => {
    renderPlanner('c=FT5001');
    const intro = within(whatFits()).getByText(/Every other Semester 2 course in this site's snapshot of NUSMods/);
    expect(intro).toHaveTextContent('The snapshot does not hold every course on NUSMods');
    expect(within(whatFits()).getByRole('link', { name: 'the About page says which codes it covers' })).toHaveAttribute(
      'href',
      '#/about',
    );
    expect(within(whatFits()).queryByText(/course on NUSMods, checked/)).not.toBeInTheDocument();
  });

  it('says the same when a typed code matches nothing', async () => {
    const user = userEvent.setup();
    renderPlanner();
    await user.type(searchBox(), 'DSA5105');
    expect(
      within(yourCourses()).getByText(
        'No Semester 2 course in this site\'s snapshot matches "DSA5105". The snapshot does not hold every course on NUSMods: the About page says which codes it covers.',
      ),
    ).toBeInTheDocument();
  });

  it('says how many courses are hidden because only their exam overlaps', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5008');
    expect(
      within(whatFits()).getByText(
        /1 more course has classes with no clash but an exam that overlaps one in your plan/,
      ),
    ).toBeInTheDocument();
    expect(within(whatFits()).queryByText('Exam Twin B')).not.toBeInTheDocument();
    expect(within(whatFits()).getByText(/untick the box to see it/)).toBeInTheDocument();
    await user.click(within(whatFits()).getByRole('checkbox', { name: 'Only courses with no clash' }));
    expect(within(whatFits()).getByText(/Classes fit, but the exam overlaps FT5008/)).toBeInTheDocument();
    // The box is already unticked and the row is on screen: no instruction to untick it.
    expect(
      within(whatFits()).getByText(
        /1 more course has classes with no clash but an exam that overlaps one in your plan\./,
      ),
    ).toBeInTheDocument();
    expect(within(whatFits()).queryByText(/untick the box/)).not.toBeInTheDocument();
  });

  it('says why nothing is drawn when every lesson is left out of the check', () => {
    renderPlanner('c=FT5006&s=FT5006|Lecture');
    const week = within(screen.getByRole('region', { name: 'Week view' }));
    expect(
      week.getByText('Nothing to draw: every lesson with a timetable is left out of the check.'),
    ).toBeInTheDocument();
    expect(week.queryByText('No class in your plan has a timetable to draw.')).not.toBeInTheDocument();
  });

  it('names the pins it kept when a pinned class clashes', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001,FT5003');
    await user.selectOptions(screen.getByLabelText('FT5003 Tutorial'), 'Class 1: Thu 1900 to 2000, every week');
    expect(
      within(status()).getByText(
        'No other choice of classes has fewer overlaps with your pins in place. Pinned classes were kept as you set them (FT5003 Tutorial class 1): unpin one to let the check try the others.',
      ),
    ).toBeInTheDocument();
  });

  it('does not blame a pin when the only pin is on a lesson with one class', () => {
    renderPlanner('c=FT5001,FT5002&p=FT5001|Lecture|1');
    expect(within(status()).getByText('1 clash')).toBeInTheDocument();
    expect(within(status()).getByText('No other choice of classes has fewer overlaps.')).toBeInTheDocument();
    expect(within(status()).queryByText(/Pinned classes were kept/)).not.toBeInTheDocument();
  });

  it('tags a lesson on the day before Chinese New Year as that, not as the eve or a holiday', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5006');
    const week = within(screen.getByRole('region', { name: 'Week view' }));
    await user.click(week.getByRole('button', { name: 'Week 4' }));
    // The calendar prints no date for the eve: Fri 5 Feb 2027 is this site's arithmetic, and says so.
    expect(week.getAllByText('Day before CNY', { selector: '.pl-ev-holiday' })).toHaveLength(1);
    expect(week.getByText('Falls on Day before Chinese New Year')).toBeInTheDocument();
    expect(week.getAllByText(/this date is this site's own arithmetic/).length).toBeGreaterThan(0);
    expect(week.queryByText(/Eve of Chinese New Year/)).not.toBeInTheDocument();
    expect(week.queryByText('Holiday')).not.toBeInTheDocument();
  });

  it('never says the calendar lists a date it does not print', () => {
    // Week 4 only: Fri 5 Feb 2027, the day before Chinese New Year.
    renderPlanner('c=FT5006&b=Friday|1500|1700|4|Shift');
    expect(
      within(status()).getByText('First on Fri 5 Feb 2027, in week 4 (Day before Chinese New Year).'),
    ).toBeInTheDocument();
    expect(within(status()).queryByText(/calendar lists as/)).not.toBeInTheDocument();
  });

  it('does not say the calendar lists the Monday after Chinese New Year, whose date it does not print', () => {
    // Week 5 only: Mon 8 Feb 2027.
    renderPlanner('c=FT5008&b=Monday|1800|1900|5|Shift');
    expect(
      within(status()).getByText(
        'First on Mon 8 Feb 2027, in week 5 (Public holiday, the Monday after Chinese New Year).',
      ),
    ).toBeInTheDocument();
    expect(within(status()).queryByText(/calendar lists as/)).not.toBeInTheDocument();
  });

  it('says a clash first falls on a date the calendar lists', () => {
    // Week 10 is the only week both meet: Fri 26 Mar 2027, Good Friday.
    renderPlanner('c=FT5006&b=Friday|1500|1700|10|Shift');
    expect(
      within(status()).getByText('First on Fri 26 Mar 2027, in week 10, which the calendar lists as Good Friday.'),
    ).toBeInTheDocument();
  });

  it('says how many codes the unit count leaves out', () => {
    renderPlanner('c=FT5001,ZZ9999');
    expect(within(yourCourses()).getByText('4 units across 1 course, 1 code not counted')).toBeInTheDocument();
  });

  it('gives two courses with one title different link names', () => {
    renderPlanner();
    expect(within(whatFits()).getByRole('link', { name: 'Twin Title FT4007 course card' })).toHaveAttribute(
      'href',
      '#/courses/FT4007',
    );
    expect(within(whatFits()).getByRole('link', { name: 'Twin Title FT5007 course card' })).toHaveAttribute(
      'href',
      '#/courses/FT5007',
    );
  });
});

describe('the incoming-plan banner', () => {
  it('lists pins and blocks, and says so when both plans hold the same courses', () => {
    renderPlanner('c=FT5001,FT5003&p=FT5003|Tutorial|1', 'c=FT5001,FT5003&p=FT5003|Tutorial|2');
    const banner = within(screen.getByRole('region', { name: 'The link you opened carries a different plan' }));
    expect(banner.getAllByText(/1 pinned class/)).toHaveLength(2);
    expect(banner.getByText(/The two hold the same courses in the same order/)).toBeInTheDocument();
  });

  it('does not add that sentence when the courses differ', () => {
    renderPlanner('c=FT5001', 'c=FT5002&b=Monday|0900|1000|1-3|Gym');
    const banner = within(screen.getByRole('region', { name: 'The link you opened carries a different plan' }));
    expect(banner.getByText(/1 block/)).toBeInTheDocument();
    expect(banner.queryByText(/The two hold the same courses/)).not.toBeInTheDocument();
  });
});

describe('share and reset', () => {
  it('closes the confirmation with Escape and returns to the button that opened it', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    await user.click(within(share()).getByRole('button', { name: 'Clear my plan' }));
    expect(within(share()).getByRole('button', { name: 'Keep my plan' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(within(share()).queryByRole('button', { name: 'Yes, clear my plan' })).not.toBeInTheDocument();
    expect(within(share()).getByRole('button', { name: 'Clear my plan' })).toHaveFocus();
    expect(window.localStorage.getItem(PLAN_KEY)).toBe('c=FT5001');
  });

  it('forgets an unanswered confirmation once the plan is emptied another way', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    await user.click(within(share()).getByRole('button', { name: 'Clear my plan' }));
    await user.click(screen.getByRole('button', { name: 'Remove FT5001' }));
    await user.type(searchBox(), 'FT5002{Enter}');
    expect(within(share()).queryByRole('button', { name: 'Yes, clear my plan' })).not.toBeInTheDocument();
    expect(within(share()).getByRole('button', { name: 'Clear my plan' })).toBeInTheDocument();
  });

  it('stops saying "Link copied" once the plan no longer matches the copied link', async () => {
    const user = userEvent.setup();
    renderPlanner('c=FT5001');
    await user.click(within(share()).getByRole('button', { name: 'Copy a link to this plan' }));
    expect(await within(share()).findByText('Link copied.')).toBeInTheDocument();
    await user.type(searchBox(), 'FT5006{Enter}');
    expect(within(share()).queryByText('Link copied.')).not.toBeInTheDocument();
  });
});

describe('a browser that will not save the plan', () => {
  it('says the plan lasts for this visit only, and does not claim it is saved', async () => {
    refuseStorage();
    const user = userEvent.setup();
    render(
      <StoreProvider catalogue={catalogue} route={{ view: 'planner', param: null, query: '' }}>
        <Planner />
      </StoreProvider>,
    );
    const warning = screen.getByText(/This browser is not letting the site save your plan/);
    // The link keeps the plan but not the courses marked as taken, and the warning says both.
    expect(warning).toHaveTextContent(
      'This browser is not letting the site save your plan or the courses you marked as taken. They last until you close or reload this page.',
    );
    expect(warning).toHaveTextContent('The link does not carry the courses marked as taken.');

    await user.type(searchBox(), 'FT5001{Enter}');
    expect(within(status()).getByText('No class clashes: every class can be attended')).toBeInTheDocument();
    expect(within(share()).getByText(/so the link is the only copy/)).toBeInTheDocument();
    expect(within(share()).queryByText(/saved only in this browser/)).not.toBeInTheDocument();
    await user.click(within(share()).getByRole('button', { name: 'Clear my plan' }));
    expect(within(share()).getByText(/Clear 1 course from this page\?/)).toBeInTheDocument();
  });

  it('says nothing of the kind when storage works', () => {
    renderPlanner('c=FT5001');
    expect(screen.queryByText(/not letting the site save/)).not.toBeInTheDocument();
    expect(
      within(share()).getByText(/Apart from the link, the plan is saved only in this browser/),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem('mcp-probe')).toBeNull();
  });
});

describe('what the reader was looking at survives a visit to another page', () => {
  it('keeps the week and the filters of the list when the Planner is shown again', async () => {
    const user = userEvent.setup();
    const first = renderPlanner('c=FT5001,FT5002');
    await user.click(
      within(screen.getByRole('region', { name: 'Week view' })).getByRole('button', { name: 'Week 9 clash' }),
    );
    await user.click(within(whatFits()).getByRole('checkbox', { name: 'Only courses with no clash' }));
    await user.type(within(whatFits()).getByLabelText('Search this list'), 'twin');
    await user.selectOptions(within(whatFits()).getByLabelText('Level'), 'Level 4000');
    first.unmount();

    renderPlanner();
    expect(screen.getByText('Week 9, from Mon 15 Mar 2027')).toBeInTheDocument();
    expect(within(whatFits()).getByRole('checkbox', { name: 'Only courses with no clash' })).not.toBeChecked();
    expect(within(whatFits()).getByLabelText('Search this list')).toHaveValue('twin');
    expect(within(whatFits()).getByLabelText('Level')).toHaveValue('4000');
    expect(within(whatFits()).getAllByRole('button', { name: /^Add / })).toHaveLength(1);
  });

  it('starts from the defaults when nothing was touched', () => {
    renderPlanner('c=FT5001');
    expect(screen.getByText('Week 1, from Mon 11 Jan 2027')).toBeInTheDocument();
    expect(within(whatFits()).getByRole('checkbox', { name: 'Only courses with no clash' })).toBeChecked();
    expect(within(whatFits()).getByLabelText('Search this list')).toHaveValue('');
  });
});

describe('week buttons', () => {
  it('have a name a screen reader can read as words', () => {
    renderPlanner('c=FT5001,FT5002');
    const first = within(screen.getByRole('region', { name: 'Week view' })).getByRole('button', {
      name: 'Week 1 clash',
    });
    expect(first.textContent).toBe('Week 1 clash');
  });
});
