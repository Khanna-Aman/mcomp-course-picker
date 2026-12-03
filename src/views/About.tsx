import { ExternalLink } from '../components/ExternalLink';
import { ReportLink } from '../components/ReportLink';
import { SITE } from '../config';
import { useFacts } from '../hooks/useFacts';
import { dateStamp } from '../lib/format';
import { buildHash } from '../lib/route';
import { useStore } from '../state/store';
import '../styles/about.css';

/** A statement from the fact file, shown with a link to its source. Renders nothing if the fact is not there. */
function FromFacts({ id }: { id: string }) {
  const facts = useFacts();
  if (facts.status !== 'ready') return null;
  const fact = facts.byId.get(id);
  if (!fact) return null;
  return (
    <p className="ab-sourced">
      {fact.statement}{' '}
      {/* Several of these sit on one page and go to different facts, so each name carries its topic. */}
      <a href={buildHash('rules', fact.id)} aria-label={`Source and quoted text: ${fact.topic}`}>
        Source and quoted text
      </a>
    </p>
  );
}

export function About() {
  const { catalogue, courses } = useStore();
  const facts = useFacts();
  const fetched = dateStamp(catalogue.generatedAt);
  const rulesRead = facts.status === 'ready' ? dateStamp(`${facts.file.readOn}T00:00:00+08:00`) : null;
  const inSemester = [...courses.values()].filter((c) => c.offerings.some((o) => o.semester === SITE.semester)).length;

  return (
    <div className="ab stack">
      <h2>About this site</h2>

      <section aria-labelledby="ab-what">
        <h3 id="ab-what">What it is, and what it is not</h3>
        <p>
          A course-choosing aid for students of the {SITE.programme}, written for the {SITE.intake}, for {SITE.acadYear}{' '}
          Semester {SITE.semester}. It was built by {SITE.author}, a student in the programme, as a personal project.
        </p>
        <p>
          It is not an NUS or School of Computing site. Nobody at NUS has checked it. It can be wrong or out of date.
          The official sources always win: the programme page, CourseReg, and the documents your own intake was given.
          Treat this site as a faster way to find the question, then confirm the answer at the source.
        </p>
      </section>

      <section aria-labelledby="ab-data">
        <h3 id="ab-data">Where each thing comes from</h3>
        <dl className="ab-list">
          <dt>Timetables, exam dates, Units, requisite text</dt>
          <dd>
            The public <ExternalLink href="https://api.nusmods.com/v2/">NUSMods API</ExternalLink>, for AY
            {catalogue.acadYear}: {courses.size} courses with codes IT5000 to IT5099, IT5100 followed by a letter, or
            level 4000 and 5000 CS and IS codes, {inSemester} of them listed for Semester {SITE.semester}. This snapshot
            was fetched on {fetched}. The site rebuilds once a day.{' '}
            <ExternalLink href="https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow">
              GitHub's documentation
            </ExternalLink>{' '}
            says that in a public repository, scheduled runs like this are turned off when there has been no repository
            activity for 60 days. If a refresh fails, it falls back to the snapshot saved with the code, which can be
            older, and the date above shows its age. When the snapshot is more than {SITE.staleAfterDays} days old,
            every page says so. From {dateStamp(`${SITE.retiredFrom}T00:00:00+08:00`)}, the day after the last Semester{' '}
            {SITE.semester} registration date this site lists, every page says the site is no longer updated.
            <FromFacts id="data-nusmods-status" />
          </dd>
          <dt>Rules</dt>
          <dd>
            Public pages of NUS, the School of Computing and the Registrar, and NUSMods (its API and its code on GitHub)
            {rulesRead ? `, read on ${rulesRead}` : ''}. A few statements quote an archived copy of an older School of
            Computing page, and some include this site's own comparison or check of its sources; each says so. Each
            statement on the <a href={buildHash('rules')}>Rules page</a> carries its link and the quoted text. Nothing
            there comes from memory, hearsay or a page behind a login. Some NUS pages block automated readers: those
            were read from the author's own browser, and each statement taken from them says so. Where a question has no
            public answer, the page lists it as open and says where to ask.
          </dd>
          <dt>Calendar dates and holidays</dt>
          <dd>
            The NUS academic calendar for {SITE.acadYear}. NUSMods gives teaching-week numbers, not dates, so this site
            maps week numbers to dates from the calendar and marks the holidays the calendar lists. It also marks the
            day before Chinese New Year, a date this site works out itself: the calendar gives an end time for classes
            on Chinese New Year eve but does not print the eve's date.
          </dd>
          <dt>Course groups</dt>
          <dd>
            The group on each course (IT50xx code, Industry readiness, Elective) is this site's own sorting by course
            code, not a ruling on what counts toward the degree. The <a href={buildHash('rules')}>Rules page</a> shows
            what the public pages say.
          </dd>
          <dt>Courses marked as taken</dt>
          <dd>
            Only what you mark on the Planner or on a course card. This site does not see your grades, passes or
            exemptions. It uses the list to leave those courses out of the Planner&apos;s list of other courses and out
            of the ranked list on Find by topic unless you ask to see them, to say so when one is also in your plan or
            when NUSMods pairs one with a course in your plan (as another code, or in preclusion text), and to count
            them apart from your plan beside the rules, with the Units NUSMods lists for each code now. The counts are
            arithmetic, not a ruling on the degree.
          </dd>
          <dt>Topic tags</dt>
          <dd>
            This site's own labels, chosen from each course's NUSMods description. They are a judgement, not data. If
            one is wrong, report it.
          </dd>
          <dt>Reviews</dt>
          <dd>
            Student reviews are on <ExternalLink href="https://nusmods.com">NUSMods</ExternalLink>, on each course's
            page. Each course card here links to that page. This site does not read, count or summarise reviews.
          </dd>
        </dl>
      </section>

      <section aria-labelledby="ab-clash">
        <h3 id="ab-clash">How the clash check works</h3>
        <p>
          A course has lesson types (lecture, tutorial, laboratory). Each lesson type has one or more classes, and a
          student attends one class per lesson type. A plan fits when one class can be chosen for every lesson type so
          that no two lessons overlap. Two lessons overlap when they are on the same day, their times overlap, and they
          share at least one teaching week.
        </p>
        <p>
          Comparing week by week is the point: two courses that each run for half the semester can use the same evening
          without clashing, and a clash in a single week is reported as that week, with its date.
        </p>
        <FromFacts id="data-nusmods-overlap" />
        <p>
          When nothing fits, the site shows the arrangement with the fewest overlaps and names each one. The search is
          checked in the test suite against a brute-force enumeration on 3,000 random timetables.
        </p>
        <p>Limits you should know:</p>
        <ul>
          <li>It trusts the days, times and week lists on NUSMods. If those are wrong, so is the answer.</li>
          <li>A lesson with no week list is assumed to meet every week, and the result is marked approximate.</li>
          <li>It does not know about travel time between venues, make-up classes or changes announced in class.</li>
          <li>It does not know whether a class has a place for you.</li>
          <li>A course with no timetable on NUSMods cannot be checked, and the page says so.</li>
        </ul>
      </section>

      <section aria-labelledby="ab-quiz">
        <h3 id="ab-quiz">How Find by topic works</h3>
        <p>
          <a href={buildHash('shortlist')}>Find by topic</a> adds fixed points when a course matches an answer, and
          lists every reason a course matched, missed or could not be judged. There is no model and no hidden weighting;
          the points table is on that page. It judges answers from this site's topic tags and the NUSMods timetable and
          exam dates, not from reviews. It knows nothing about your background or the degree rules, and it leaves out
          the courses you marked as taken unless you ask to see them. A high count means a course matches what you
          ticked, nothing more.
        </p>
      </section>

      <section aria-labelledby="ab-privacy">
        <h3 id="ab-privacy">Privacy</h3>
        <ul>
          <li>No account, no cookies, no analytics, no advertising, no requests to any other site.</li>
          <li>
            Your plan, the courses you mark as taken and the theme you pick stay in this browser's storage. Clearing the
            plan removes the plan, not the courses marked as taken; clearing the browser's site data removes all three.
          </li>
          <li>
            Your answers on Find by topic are kept for this tab only. They go when you close the tab or press "Clear my
            answers".
          </li>
          <li>
            A link you copy from the planner contains the plan itself: course codes, chosen classes, lesson types left
            out of the check, and the days, times, weeks and labels of your other commitments. Anyone you send it to can
            read those. It does not contain the courses you marked as taken.
          </li>
          <li>
            The site is hosted on GitHub Pages. GitHub's documentation says that when a Pages site is visited, the
            visitor's IP address is logged and stored for security purposes.{' '}
            <ExternalLink href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection">
              GitHub's note on data collection
            </ExternalLink>
          </li>
        </ul>
      </section>

      <section aria-labelledby="ab-errors">
        <h3 id="ab-errors">Corrections</h3>
        <p>
          The footer of the site has a report link that opens a prefilled issue on GitHub. Say what is wrong and link a
          public page that shows the right answer. Corrections are made in the open, in the{' '}
          <ExternalLink href={SITE.repoUrl}>source repository</ExternalLink>, where the history of every statement can
          be read.
        </p>
        <p>
          <ReportLink where="the About page" />
        </p>
      </section>

      <section aria-labelledby="ab-code">
        <h3 id="ab-code">Source code</h3>
        <p>
          The code is open under the MIT licence at <ExternalLink href={SITE.repoUrl}>{SITE.repoUrl}</ExternalLink>.
          Timetable data belongs to its sources and is shown here with attribution.
        </p>
      </section>
    </div>
  );
}
