import { render, screen, within } from '@testing-library/react';
import factFile from '../data/facts.json';
import type { FactFile } from '../lib/facts';
import type { Catalogue } from '../lib/types';
import { StoreProvider } from '../state/StoreProvider';
import { Courses } from '../views/Courses';
import { course, lesson } from './fixtures';

/**
 * The sourced notes on a course card, read from the real fact file (no
 * stand-in): a course the file has notes for shows every one of them, each
 * with its sources.
 */

const FACTS = factFile as FactFile;
const notesOf = (code: string) => FACTS.courseNotes.filter((n) => n.code === code);

const CATALOGUE: Catalogue = {
  acadYear: '2026/2027',
  generatedAt: '2026-12-03T06:50:19.132Z',
  source: 'test',
  courses: [
    {
      ...course('IT5003', [lesson('Lecture', '1', 'Wednesday', '1830', '2030')]),
      title: 'Data Structures and Algorithms',
      group: 'essential',
    },
    { ...course('CS5999', [lesson('Lecture', '1', 'Monday', '1900', '2100')]), title: 'Invented Course' },
  ],
};

function featuredCard(code: string): HTMLElement {
  return screen
    .getAllByRole('heading', { level: 3, name: new RegExp(`^${code} `) })[0]
    .closest('article') as HTMLElement;
}

describe('course notes on a card', () => {
  it('uses a course that has notes in the fact file', () => {
    expect(notesOf('IT5003').length).toBeGreaterThan(0);
    expect(notesOf('CS5999')).toHaveLength(0);
  });

  it('shows every note the fact file holds for the course, with its sources', async () => {
    render(
      <StoreProvider catalogue={CATALOGUE} route={{ view: 'courses', param: 'IT5003', query: '' }}>
        <Courses code="IT5003" />
      </StoreProvider>,
    );
    const card = within(featuredCard('IT5003'));
    expect(await card.findByText(/^Notes from public sources, read \d+ [A-Z][a-z]{2} \d{4}$/)).toBeInTheDocument();
    for (const note of notesOf('IT5003')) {
      expect(card.getByText(note.note)).toBeInTheDocument();
    }
    const list = featuredCard('IT5003').querySelector('.course-notes-list');
    expect(list?.children).toHaveLength(notesOf('IT5003').length);
    // Each source is a link to the public page it was read from.
    const first = notesOf('IT5003')[0].sources[0];
    expect(card.getAllByRole('link').some((a) => a.getAttribute('href') === first.url)).toBe(true);
  });

  it('shows the IT5002 exam-date row beside the exam line on its card, and on no other card', async () => {
    const withIt5002: Catalogue = {
      ...CATALOGUE,
      courses: [
        ...CATALOGUE.courses,
        {
          ...course('IT5002', [lesson('Lecture', '1', 'Tuesday', '1830', '2030')], {
            examDate: '2027-05-03T09:00:00.000Z',
            examDuration: 120,
          }),
          title: 'Computer Systems and Applications',
          group: 'essential',
        },
      ],
    };
    render(
      <StoreProvider catalogue={withIt5002} route={{ view: 'courses', param: 'IT5002', query: '' }}>
        <Courses code="IT5002" />
      </StoreProvider>,
    );
    const exam = within(featuredCard('IT5002')).getByText('Exam', { selector: 'dt' }).nextElementSibling as HTMLElement;
    const link = await within(exam).findByRole('link', { name: 'Source and quoted text: IT5002 exam date' });
    expect(link).toHaveAttribute('href', '#/rules/sched-it5002-exam-date');
    const row = FACTS.facts.find((f) => f.id === 'sched-it5002-exam-date');
    expect(row).toBeDefined();
    expect(exam).toHaveTextContent('Mon 3 May 2027, 1700 to 1900');
    expect(exam).toHaveTextContent(`From the Rules page ${row?.statement} Source and quoted text`);
    // Only the IT5002 cards (the linked one and its place in the list) carry the row.
    const rows = screen.getAllByRole('link', { name: /^Source and quoted text: / });
    expect(rows.length).toBeGreaterThan(0);
    for (const a of rows) expect(a.closest('article')?.querySelector('.co-code')?.textContent).toBe('IT5002');
  });

  it('describes NUSMods in the words of its own sourced row, not as run by students', async () => {
    const withNusmodsNote: Catalogue = {
      ...CATALOGUE,
      courses: [
        ...CATALOGUE.courses,
        {
          ...course('IT5009', [lesson('Lecture', '1', 'Friday', '1830', '2030')]),
          title: 'Agentic AI Fundamentals',
          group: 'essential',
        },
      ],
    };
    render(
      <StoreProvider catalogue={withNusmodsNote} route={{ view: 'courses', param: 'IT5009', query: '' }}>
        <Courses code="IT5009" />
      </StoreProvider>,
    );
    const card = within(featuredCard('IT5009'));
    const origin = await card.findAllByText(
      'From NUSMods, a volunteer-run project that says it does not work for NUS.',
    );
    expect(origin.length).toBeGreaterThan(0);
    expect(card.queryByText(/run by students/)).not.toBeInTheDocument();
  });
});
