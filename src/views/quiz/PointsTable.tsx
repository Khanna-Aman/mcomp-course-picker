import { forwardRef } from 'react';
import { ExternalLink } from '../../components/ExternalLink';
import { ReportLink } from '../../components/ReportLink';
import { dateStamp } from '../../lib/format';
import { MAX_OTHER_TOPICS } from '../../lib/quiz';
import { buildHash } from '../../lib/route';
import { pointsRows } from './pointsRows';
import { pointsText } from './reasons';

interface Props {
  semester: number;
  /** ISO instant the NUSMods timetable snapshot was fetched. */
  timetableFetched: string;
}

/**
 * The whole scoring rule, as a table built from POINTS, with what the
 * page cannot know stated beside it. The ref lands on the heading so the link in
 * the introduction can move focus here.
 */
export const PointsTable = forwardRef<HTMLHeadingElement, Props>(function PointsTable(
  { semester, timetableFetched },
  ref,
) {
  const rows = pointsRows();
  return (
    <section className="qz-how panel" aria-labelledby="qz-how-title">
      <h3 id="qz-how-title" ref={ref} tabIndex={-1}>
        How the points work
      </h3>
      <p>
        There is no model and no hidden weighting. Each answer you give adds the points below to every course that
        matches it, and a course&apos;s points are the sum.
      </p>

      <table className="qz-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              Question
            </th>
            <th scope="col" role="columnheader">
              What earns the points
            </th>
            <th scope="col" role="columnheader" className="qz-table-n">
              Points
            </th>
            <th scope="col" role="columnheader">
              Where the data comes from
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={row.key} role="row">
              <th scope="row" role="rowheader">
                {row.question}
              </th>
              <td role="cell" data-label="Earns points when">
                {row.earns}
              </td>
              <td role="cell" data-label="Points" className="qz-table-n">
                {row.each ? `${pointsText(row.points)} each` : pointsText(row.points)}
              </td>
              <td role="cell" data-label="Data from">
                {row.source}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="qz-limits">
        <li>
          Besides its main topic, a course scores for at most {MAX_OTHER_TOPICS} further matching topics, however many
          you tick. Further matches are listed with no points.
        </li>
        <li>
          The most points possible is what a course would get by matching every question you answered. It changes with
          your answers.
        </li>
        <li>
          Courses with the same points share a position and are listed in course-code order. The order within a tie
          means nothing.
        </li>
        <li>
          The list is every course in this site&apos;s snapshot that NUSMods lists for Semester {semester}, except the
          courses you marked as taken, which you can ask to see. Leaving out level-4000 courses or taken courses takes
          them off the list and changes no points.
        </li>
        <li>
          Lecture times, free days and exams come from the NUSMods timetable, fetched {dateStamp(timetableFetched)}.
        </li>
        <li>
          Topic tags are labels this site gave each course from its NUSMods description. They are a judgement, not data.
          A course with no tag gets no topic points, and that does not make it a worse course.
        </li>
        <li>
          Student reviews play no part. This site does not read or summarise them. They are on{' '}
          <ExternalLink href="https://nusmods.com">NUSMods</ExternalLink>, and each course card links to its page there.
        </li>
        <li>
          This page knows nothing about your background, your grades, prerequisites or the degree rules. Check the{' '}
          <a href={buildHash('rules')}>Rules page</a> and each course card before you decide.
        </li>
        <li>High points mean a course matches what you ticked, and nothing more.</li>
      </ul>

      <p>
        <ReportLink where="the Find by topic page, how the points work" />
      </p>
    </section>
  );
});
