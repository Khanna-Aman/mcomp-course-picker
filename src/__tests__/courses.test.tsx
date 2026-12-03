import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Catalogue, Course } from '../lib/types';
import { refuseStorage } from '../setupTests';
import { StoreProvider } from '../state/StoreProvider';
import { Courses } from '../views/Courses';
import { course, lesson } from './fixtures';

// The real notes load the fact file in the background. These tests only check where the page places them, so a
// stand-in will do; courses.notes.test.tsx renders the real notes from the fact file.
vi.mock('../components/CourseNotes', () => ({
  CourseNotes: ({ code }: { code: string }) => <div data-testid="course-notes">{code}</div>,
}));

const named = (c: Course, extra: Partial<Course>): Course => ({ ...c, ...extra });

// Real codes where the test wants the site's card data (topic tags); CS59xx codes have no card.
const CATALOGUE: Catalogue = {
  acadYear: '2026/2027',
  generatedAt: '2026-12-03T06:50:19.132Z',
  source: 'test',
  courses: [
    named(
      course('CS5242', [
        lesson('Lecture', '1', 'Monday', '1830', '2030'),
        lesson('Tutorial', '1', 'Monday', '2030', '2130', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
      ]),
      {
        title: 'Neural Networks and Deep Learning',
        description: 'About deep neural networks.',
        workload: [2, 1, 0, 5, 2],
        prerequisite: 'Must have completed CS3244.',
      },
    ),
    named(
      course(
        'IT5003',
        [
          lesson('Lecture', '1', 'Wednesday', '1830', '2030'),
          lesson('Laboratory', '1', 'Monday', '1400', '1600'),
          lesson('Laboratory', '2', 'Monday', '1600', '1800'),
          lesson('Laboratory', '3', 'Saturday', '1000', '1200'),
        ],
        { examDate: '2027-04-27T09:00:00.000Z', examDuration: 120 },
      ),
      { title: 'Data Structures and Algorithms', group: 'essential' },
    ),
    named(course('IS5451', [lesson('Lecture', '1', 'Friday', '1000', '1200')]), {
      title: 'AIoT Solutions and Development',
      aliases: ['IS4151'],
    }),
    named(course('IS4151', [lesson('Lecture', '1', 'Friday', '1000', '1200')]), {
      title: 'AIoT Solutions and Development',
      level: 4000,
      aliases: ['IS5451'],
    }),
    named(course('CS5999', [lesson('Lecture', '1', 'Monday', '1900', '2100')]), { title: 'Invented Evening Course' }),
    named(course('CS5998', [lesson('Lecture', '1', 'Thursday', '1000', '1200')], {}, 1), {
      title: 'Invented Semester One Course',
    }),
    named(course('CS5997', []), { title: 'Invented Course Without Timetable' }),
  ],
};

function renderCourses(code: string | null = null, saved = '', catalogue: Catalogue = CATALOGUE) {
  if (saved) window.localStorage.setItem('mcp-plan', saved);
  return render(
    <StoreProvider catalogue={catalogue} route={{ view: 'courses', param: code, query: '' }}>
      <Courses code={code} />
    </StoreProvider>,
  );
}

const list = () => within(screen.getByRole('region', { name: 'All courses' }));
const listed = () =>
  list()
    .getAllByRole('article')
    .map((a) => a.querySelector('.co-code')?.textContent);
const cardFor = (code: string) => list().getByRole('article', { name: new RegExp(`^${code} `) });

// Each test starts with empty storage (src/setupTests.ts).

describe('Courses, marking a course as taken', () => {
  it('marks and unmarks a course from its card, with a badge, and keeps it out of the plan', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=CS5242');
    const card = within(cardFor('IT5003'));
    expect(card.queryByText('Taken')).not.toBeInTheDocument();
    await user.click(card.getByRole('button', { name: 'Mark as taken IT5003' }));
    expect(window.localStorage.getItem('mcp-taken')).toBe('IT5003');
    expect(window.localStorage.getItem('mcp-plan')).toBe('c=CS5242');
    expect(cardFor('IT5003')).toHaveTextContent('Marked as Taken');
    expect(screen.getByText('IT5003 marked as taken.')).toBeInTheDocument();
    // The card stays on the list: this page shows every course and only adds the badge.
    expect(listed()).toContain('IT5003');

    await user.click(card.getByRole('button', { name: 'Unmark as taken IT5003' }));
    expect(window.localStorage.getItem('mcp-taken')).toBeNull();
    expect(screen.getByText('IT5003 is no longer marked as taken.')).toBeInTheDocument();
    expect(card.queryByText('Taken')).not.toBeInTheDocument();
  });

  it('shows the badge for a course marked earlier', () => {
    window.localStorage.setItem('mcp-taken', 'CS5242,ZZ9999');
    renderCourses();
    expect(within(cardFor('CS5242')).getByText('Taken')).toBeInTheDocument();
    expect(within(cardFor('IT5003')).queryByText('Taken')).not.toBeInTheDocument();
  });
});

describe('Courses', () => {
  it('lists the courses NUSMods lists for Semester 2 and says how many are hidden', () => {
    renderCourses();
    // CS5997 is listed for Semester 2 with no class: it is shown, and the hidden count does not include it.
    expect(listed()).toEqual(['CS5242', 'CS5997', 'CS5999', 'IS4151', 'IS5451', 'IT5003']);
    expect(screen.getByText('Showing 6 of 7 courses.')).toBeInTheDocument();
    expect(screen.getByText('1 that NUSMods does not list for Semester 2 is hidden.')).toBeInTheDocument();
    expect(screen.queryByText(/with no Semester 2 class/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows what the snapshot says on a card, and says when it has nothing', () => {
    renderCourses();
    const it5003 = within(cardFor('IT5003'));
    // The group is named by code, not by degree rule: Annex A does not list every IT50xx code.
    expect(it5003.getByText('IT50xx code · 4 units')).toBeInTheDocument();
    expect(screen.queryByText(/Essential/)).not.toBeInTheDocument();
    expect(it5003.getByText('Algorithms and theory')).toBeInTheDocument();
    expect(cardFor('IT5003')).toHaveTextContent('Lecture Wed 1830 to 2030, every week');
    expect(cardFor('IT5003')).toHaveTextContent('Laboratory 3 class times to choose from');
    expect(cardFor('IT5003')).toHaveTextContent('Tue 27 Apr 2027, 1700 to 1900');

    expect(cardFor('CS5242')).toHaveTextContent('No exam listed on NUSMods');
    expect(cardFor('CS5997')).toHaveTextContent('No timetable on NUSMods');
    expect(cardFor('CS5997')).not.toHaveTextContent(/yet/);
    // No plan yet, so no card claims to fit or clash.
    expect(screen.queryByText('Your plan')).not.toBeInTheDocument();
    expect(screen.getByText(/^Your plan is empty\. Add a course and each card/)).toBeInTheDocument();
  });

  it('links every card, with or without topic tags, to its course page on NUSMods for the reviews', () => {
    renderCourses();
    for (const code of ['CS5242', 'CS5997', 'CS5999', 'IS4151', 'IS5451', 'IT5003']) {
      const card = within(cardFor(code));
      expect(card.getByRole('link', { name: `On NUSMods (reviews of ${code})` })).toHaveAttribute(
        'href',
        `https://nusmods.com/courses/${code}`,
      );
      expect(cardFor(code)).toHaveTextContent(
        `ReviewsOn NUSMods (reviews of ${code}). This site does not read or summarise them.`,
      );
    }
  });

  it('mentions reviews only in that one line, and says on the page that it does not read them', () => {
    renderCourses();
    for (const article of list().getAllByRole('article')) {
      // The "Reviews" label and the link's spoken name, nothing else.
      expect(article.textContent?.match(/review/gi), article.textContent ?? '').toHaveLength(2);
      const external = within(article)
        .getAllByRole('link')
        .filter((a) => a.getAttribute('href')?.startsWith('https://nusmods.com'));
      expect(external).toHaveLength(1);
    }
    const intro = screen.getByText(/Student reviews are on/);
    expect(intro).toHaveTextContent(
      'Student reviews are on NUSMods, and each card links to its course page there. This site does not read or summarise them.',
    );
    expect(within(intro).getByRole('link', { name: 'NUSMods' })).toHaveAttribute('href', 'https://nusmods.com');
    expect(screen.queryByRole('combobox', { name: 'Sort by' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Has reviews' })).not.toBeInTheDocument();
  });

  it('filters by text', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.type(screen.getByRole('searchbox', { name: 'Search code or title' }), 'neural');
    expect(listed()).toEqual(['CS5242']);
    expect(screen.getByText('Showing 1 of 7 courses.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(listed()).toHaveLength(6);
    // The button is gone, so focus lands on the new count.
    expect(screen.getByText('Showing 6 of 7 courses.').closest('p')).toHaveFocus();
    expect(screen.getByRole('searchbox', { name: 'Search code or title' })).toHaveValue('');
  });

  it('says so when nothing matches', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.type(screen.getByRole('searchbox', { name: 'Search code or title' }), 'zzzz');
    expect(screen.getByText('No course matches these filters.')).toBeInTheDocument();
    expect(screen.getByText('Showing 0 of 7 courses.')).toBeInTheDocument();
  });

  it('filters by topic with toggle buttons, matching any chosen topic', async () => {
    const user = userEvent.setup();
    renderCourses();
    const theory = screen.getByRole('button', { name: 'Algorithms and theory' });
    expect(theory).toHaveAttribute('aria-pressed', 'false');
    // Only topics that a listed course carries are offered.
    expect(screen.queryByRole('button', { name: 'Quantum computing' })).not.toBeInTheDocument();

    await user.click(theory);
    expect(theory).toHaveAttribute('aria-pressed', 'true');
    expect(listed()).toEqual(['IT5003']);

    await user.click(screen.getByRole('button', { name: 'Deep learning' }));
    expect(listed()).toEqual(['CS5242', 'IT5003']);
    expect(screen.getByText(/^Chosen: Algorithms and theory, Deep learning\./)).toBeInTheDocument();

    await user.click(theory);
    expect(listed()).toEqual(['CS5242']);
  });

  it('filters by group, level, evening lectures and listed exam', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'essential');
    expect(listed()).toEqual(['IT5003']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'all');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Level' }), '4000');
    expect(listed()).toEqual(['IS4151']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Level' }), 'all');

    await user.click(screen.getByRole('checkbox', { name: 'Evening lectures only' }));
    expect(listed()).toEqual(['CS5242', 'CS5999', 'IT5003']);
    await user.click(screen.getByRole('checkbox', { name: 'No exam listed' }));
    expect(listed()).toEqual(['CS5242', 'CS5999']);
  });

  it('shows courses with no Semester 2 class when asked, clearly marked', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.click(screen.getByRole('checkbox', { name: 'Offered in Semester 2' }));
    expect(listed()).toContain('CS5998');
    const off = cardFor('CS5998');
    expect(off).toHaveTextContent('NUSMods lists no Semester 2 class');
    expect(off).toHaveTextContent('Semester 1');
    expect(off).toHaveTextContent('Lecture Thu 1000 to 1200, every week');
    expect(off).not.toHaveTextContent('No exam listed');
    expect(within(off).queryByRole('button', { name: /Add to plan/ })).not.toBeInTheDocument();
  });

  it('lists the courses in code order whatever order the snapshot holds them in', () => {
    renderCourses(null, '', { ...CATALOGUE, courses: [...CATALOGUE.courses].reverse() });
    expect(listed()).toEqual(['CS5242', 'CS5997', 'CS5999', 'IS4151', 'IS5451', 'IT5003']);
  });

  it('opens the linked course first, with details shown and focus on its heading', () => {
    renderCourses('CS5242');
    const heading = screen.getAllByRole('heading', { name: 'CS5242 Neural Networks and Deep Learning' })[0];
    expect(heading).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Back to all courses' })).toHaveAttribute('href', '#/courses');

    const featured = heading.closest('article') as HTMLElement;
    const card = within(featured);
    expect(card.getByRole('button', { name: 'Details CS5242' })).toHaveAttribute('aria-expanded', 'true');
    expect(card.getByText('About deep neural networks.')).toBeInTheDocument();
    expect(card.getByText('Hours per week, as listed on NUSMods')).toBeInTheDocument();
    expect(card.getByText('Must have completed CS3244.')).toBeInTheDocument();
    expect(card.getByText('As written on NUSMods; this site does not check them.')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'On NUSMods (reviews of CS5242)' })).toHaveAttribute(
      'href',
      'https://nusmods.com/courses/CS5242',
    );
    // Open, the card still has one link to NUSMods and nothing about reviews in its details.
    const toNusmods = card
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('https://nusmods.com'));
    expect(toNusmods).toHaveLength(1);
    expect(featured.querySelector('.co-details')).not.toHaveTextContent(/review/i);
    expect(card.getByRole('link', { name: 'Report an error' })).toBeInTheDocument();
    expect(card.getByTestId('course-notes')).toHaveTextContent('CS5242');
    // The full list is still there, below.
    expect(listed()).toHaveLength(6);
  });

  it('accepts a course code in lower case', () => {
    renderCourses('it5003');
    expect(screen.getAllByRole('heading', { name: 'IT5003 Data Structures and Algorithms' })[0]).toHaveFocus();
  });

  it('says when the linked code is not in the snapshot and still shows the list', () => {
    renderCourses('ZZ9999');
    const message = screen.getByText(/^No course with that code in the NUSMods snapshot/);
    expect(message).toHaveTextContent(
      'No course with that code in the NUSMods snapshot: ZZ9999. The full list is below.',
    );
    // Focus lands on the message, so a screen reader reads it instead of leaving the reader at the top.
    expect(message).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Back to all courses' })).toBeInTheDocument();
    expect(listed()).toHaveLength(6);
  });

  it('does not print back a linked code made of odd characters, and treats a blank one as no code', () => {
    const odd = `${String.fromCharCode(0x202e)}<b>EVIL`;
    const { unmount } = renderCourses(odd);
    const message = screen.getByText(/^No course with that code in the NUSMods snapshot/);
    expect(message).toHaveTextContent('No course with that code in the NUSMods snapshot. The full list is below.');
    expect(message).not.toHaveTextContent('EVIL');
    unmount();

    renderCourses('   ');
    expect(screen.queryByText(/No course with that code/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to all courses' })).not.toBeInTheDocument();
    expect(listed()).toHaveLength(6);
  });

  it('opens and closes the details of a card', async () => {
    const user = userEvent.setup();
    renderCourses();
    const toggle = within(cardFor('CS5999')).getByRole('button', { name: 'Details CS5999' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const card = within(cardFor('CS5999'));
    expect(card.getByText('NUSMods gives no description.')).toBeInTheDocument();
    expect(card.getByText('NUSMods lists no prerequisite, corequisite or preclusion for CS5999.')).toBeInTheDocument();
    expect(cardFor('CS5999').querySelector('.co-details')).not.toHaveTextContent(/review/i);
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(card.queryByText('NUSMods gives no description.')).not.toBeInTheDocument();
  });

  it('adds a course to the plan and removes it again', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' }));

    const added = within(cardFor('CS5242'));
    expect(added.getByRole('button', { name: 'Remove from plan CS5242' })).toBeInTheDocument();
    expect(cardFor('CS5242').querySelector('.co-code')).toHaveClass('marked');
    expect(added.getByText('In your plan')).toBeInTheDocument();
    expect(window.localStorage.getItem('mcp-plan')).toBe('c=CS5242');
    // The other cards now say whether they fit beside it.
    expect(within(cardFor('IT5003')).getByText('No clash with your plan')).toBeInTheDocument();
    expect(within(cardFor('CS5999')).getByText(/^Clashes with CS5242 on Mon/)).toBeInTheDocument();
    expect(within(cardFor('CS5997')).getByText('Cannot be checked: no timetable on NUSMods')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Your plan' })).getByRole('link', { name: 'CS5242' }),
    ).toHaveAttribute('href', '#/courses/CS5242');

    await user.click(added.getByRole('button', { name: 'Remove from plan CS5242' }));
    expect(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' })).toBeInTheDocument();
    expect(cardFor('CS5242').querySelector('.co-code')).not.toHaveClass('marked');
    expect(window.localStorage.getItem('mcp-plan')).toBeNull();
    expect(screen.queryByText('No clash with your plan')).not.toBeInTheDocument();
  });

  it('offers the fit filter only when there is a plan', async () => {
    const user = userEvent.setup();
    renderCourses();
    const fits = screen.getByRole('checkbox', { name: 'No clash with my plan' });
    expect(fits).toBeDisabled();
    expect(fits).toHaveAccessibleDescription(/Your plan is empty/);

    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' }));
    expect(fits).toBeEnabled();
    await user.click(fits);
    // CS5999 clashes and CS5997 cannot be checked. CS5242 stays: it is the plan.
    expect(listed()).toEqual(['CS5242', 'IS4151', 'IS5451', 'IT5003']);
  });

  it('lists the clashing lessons in the details of a course that clashes', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=CS5242');
    await user.click(within(cardFor('CS5999')).getByRole('button', { name: 'Details CS5999' }));
    expect(
      within(cardFor('CS5999')).getByText(
        'CS5242 Lecture class 1, Mon 1830 to 2030 overlaps CS5999 Lecture class 1, Mon 1900 to 2100 in every week.',
      ),
    ).toBeInTheDocument();
  });

  it('says "them" for two courses with no timetable', () => {
    const two: Catalogue = {
      ...CATALOGUE,
      courses: [...CATALOGUE.courses, { ...course('CS5996', []), title: 'Second Course Without Timetable' }],
    };
    renderCourses(null, 'c=CS5996,CS5997', two);
    expect(screen.getByRole('region', { name: 'Your plan' })).toHaveTextContent(
      'No timetable on NUSMods for CS5996 and CS5997, so nothing can be checked against them.',
    );
  });

  it('explains what the fit lines leave out of a plan it cannot fully check', () => {
    renderCourses(null, 'c=CS5242,ZZ9999,CS5998,CS5997&p=CS5242%7CLecture%7C9');
    const plan = screen.getByRole('region', { name: 'Your plan' });
    expect(plan).toHaveTextContent('ZZ9999 is in your plan but not in the NUSMods snapshot');
    expect(plan).toHaveTextContent('NUSMods lists no Semester 2 class for CS5998');
    expect(plan).toHaveTextContent('No timetable on NUSMods for CS5997, so nothing can be checked against it.');
    // The pin may never have existed (a hand-made link), so the sentence does not say "no longer".
    expect(plan).toHaveTextContent(
      'A class you pinned is not in the NUSMods snapshot (CS5242 Lecture class 9), so that pin was ignored.',
    );
    expect(plan).not.toHaveTextContent('no longer');
  });

  it('says when a fit rests on an assumed week list', () => {
    const dated = named(
      course('CS5996', [lesson('Lecture', '1', 'Tuesday', '1830', '2030', { start: '2027-01-11', end: '2027-04-16' })]),
      { title: 'Invented Course With Dates' },
    );
    renderCourses(null, 'c=CS5996', { ...CATALOGUE, courses: [...CATALOGUE.courses, dated] });
    expect(screen.getByRole('region', { name: 'Your plan' })).toHaveTextContent(
      'A lesson in your plan has no list of week numbers on NUSMods, so every week was assumed.',
    );
    expect(cardFor('CS5242')).toHaveTextContent(
      'No clash with your plan. A lesson has no list of week numbers on NUSMods, so every week was assumed.',
    );
  });

  it('stops adding courses when the plan is full', () => {
    renderCourses(null, 'c=AA5001,AA5002,AA5003,AA5004,AA5005,AA5006,AA5007,AA5008,AA5009,AA5010,AA5011,AA5012');
    expect(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' })).toBeDisabled();
    expect(cardFor('CS5242')).toHaveTextContent('Your plan holds 12 courses, the most this site keeps.');
  });

  it('says beside the list when the browser will not keep the plan, and says nothing when it does', async () => {
    const { unmount } = renderCourses(null, 'c=CS5242');
    expect(screen.queryByText(/not letting the site save your plan/)).not.toBeInTheDocument();
    unmount();

    refuseStorage();
    const user = userEvent.setup();
    renderCourses();
    const sentence = list().getByText(
      'This browser is not letting the site save your plan or the courses you marked as taken, so they last until you close or reload this page.',
    );
    expect(sentence).toBeInTheDocument();
    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' }));
    // The plan still works for the visit.
    expect(within(cardFor('CS5242')).getByRole('button', { name: 'Remove from plan CS5242' })).toBeInTheDocument();
  });

  it('says NUSMods lists a course as another code for one in the plan, not an ordinary clash', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=IS4151');
    expect(cardFor('IS5451')).toHaveTextContent('Your planNUSMods lists it as another code for IS4151');
    expect(cardFor('IS5451')).not.toHaveTextContent('Clashes with IS4151');
    await user.click(within(cardFor('IS5451')).getByRole('button', { name: 'Details IS5451' }));
    expect(
      within(cardFor('IS5451')).getByText(
        'IS4151 Lecture class 1, Fri 1000 to 1200 overlaps IS5451 Lecture class 1, Fri 1000 to 1200 in every week. NUSMods lists IS5451 as another code for IS4151.',
      ),
    ).toBeInTheDocument();
  });

  it('links a course to its own NUSMods page, not to the page of another code for the same class', () => {
    renderCourses('IS5451');
    const featured = screen
      .getAllByRole('heading', { name: 'IS5451 AIoT Solutions and Development' })[0]
      .closest('article') as HTMLElement;
    expect(within(featured).getByRole('link', { name: 'On NUSMods (reviews of IS5451)' })).toHaveAttribute(
      'href',
      'https://nusmods.com/courses/IS5451',
    );
    expect(within(featured).getAllByRole('link', { name: 'IS4151' })[0]).toHaveAttribute('href', '#/courses/IS4151');
    expect(featured).toHaveTextContent('Other code NUSMods lists for this course: IS4151.');
    expect(featured).not.toHaveTextContent(/same class/);
  });

  it('says which courses in the plan clash with each other', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=CS5242,CS5999');
    const plan = screen.getByRole('region', { name: 'Your plan' });
    expect(plan).toHaveTextContent('Your plan already clashes with itself. Overlapping: CS5242 and CS5999.');
    expect(cardFor('CS5999')).toHaveTextContent('In your plan. Clashes there with CS5242.');
    expect(cardFor('CS5242')).toHaveTextContent('In your plan. Clashes there with CS5999.');
    // A course that is in the plan and overlaps nothing says only that it is in the plan.
    expect(cardFor('IT5003')).not.toHaveTextContent('Clashes there');

    await user.click(within(cardFor('CS5999')).getByRole('button', { name: 'Details CS5999' }));
    const card = within(cardFor('CS5999'));
    expect(card.getByRole('heading', { name: 'Clashes inside your plan' })).toBeInTheDocument();
    expect(
      card.getByText(
        'CS5242 Lecture class 1, Mon 1830 to 2030 overlaps CS5999 Lecture class 1, Mon 1900 to 2100 in every week.',
      ),
    ).toBeInTheDocument();
  });

  it('names the exams in the plan that overlap', () => {
    const sameDay = named(
      course('CS5996', [lesson('Lecture', '1', 'Friday', '0900', '1100')], {
        examDate: '2027-04-27T09:30:00.000Z',
        examDuration: null,
      }),
      { title: 'Invented Course With Exam' },
    );
    renderCourses(null, 'c=IT5003,CS5996', { ...CATALOGUE, courses: [...CATALOGUE.courses, sameDay] });
    const plan = screen.getByRole('region', { name: 'Your plan' });
    expect(plan).toHaveTextContent(
      'Exams in your plan overlap: IT5003 (Tue 27 Apr 2027, 1700) and CS5996 (Tue 27 Apr 2027, 1730). NUSMods lists no length for at least one exam, so two hours were assumed.',
    );
    expect(cardFor('CS5996')).toHaveTextContent('In your plan. Its exam overlaps the IT5003 exam.');
  });

  it('switches the fit filter off for good when the plan empties', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=CS5242');
    const fits = screen.getByRole('checkbox', { name: 'No clash with my plan' });
    await user.click(fits);
    expect(fits).toBeChecked();
    expect(listed()).toEqual(['CS5242', 'IS4151', 'IS5451', 'IT5003']);

    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Remove from plan CS5242' }));
    expect(fits).not.toBeChecked();
    expect(fits).toBeDisabled();
    expect(listed()).toHaveLength(6);
    // Nothing is filtered, so nothing offers to clear a filter.
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    // A new plan does not bring the filter back by itself.
    await user.click(within(cardFor('CS5999')).getByRole('button', { name: 'Add to plan CS5999' }));
    expect(fits).toBeEnabled();
    expect(fits).not.toBeChecked();
    expect(listed()).toHaveLength(6);
  });

  it('moves focus to the count when removing a course takes its card off the list', async () => {
    const user = userEvent.setup();
    renderCourses(null, 'c=CS5242,CS5999');
    await user.click(screen.getByRole('checkbox', { name: 'No clash with my plan' }));
    expect(listed()).toContain('CS5999');

    // Out of the plan, CS5999 clashes with CS5242, so the fit filter drops its card and the button with it.
    await user.click(within(cardFor('CS5999')).getByRole('button', { name: 'Remove from plan CS5999' }));
    expect(listed()).not.toContain('CS5999');
    expect(screen.getByText(/^Showing \d+ of 7 courses\.$/).closest('p')).toHaveFocus();
  });

  it('keeps focus on the button and says aloud what changed when a course is added or removed', async () => {
    const user = userEvent.setup();
    renderCourses();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' }));
    expect(status).toHaveTextContent('CS5242 added to your plan. Your plan now has 1 course.');
    expect(within(cardFor('CS5242')).getByRole('button', { name: 'Remove from plan CS5242' })).toHaveFocus();

    await user.click(within(cardFor('IT5003')).getByRole('button', { name: 'Add to plan IT5003' }));
    expect(status).toHaveTextContent('IT5003 added to your plan. Your plan now has 2 courses.');

    await user.click(within(cardFor('CS5242')).getByRole('button', { name: 'Remove from plan CS5242' }));
    expect(status).toHaveTextContent('CS5242 removed from your plan. Your plan now has 1 course.');
    expect(within(cardFor('CS5242')).getByRole('button', { name: 'Add to plan CS5242' })).toHaveFocus();
  });

  it('finds nothing for a search made only of punctuation', async () => {
    const user = userEvent.setup();
    renderCourses();
    await user.type(screen.getByRole('searchbox', { name: 'Search code or title' }), '%%');
    expect(screen.getByText('Showing 0 of 7 courses.')).toBeInTheDocument();
    expect(screen.getByText('No course matches these filters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
