# MComp Course Picker (unofficial)

[![Live site](https://img.shields.io/badge/live%20site-GitHub%20Pages-2f5d50)](https://khanna-aman.github.io/mcomp-course-picker/)
[![CI](https://github.com/Khanna-Aman/mcomp-course-picker/actions/workflows/ci.yml/badge.svg)](https://github.com/Khanna-Aman/mcomp-course-picker/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-informational)](LICENSE)

A static site for students of the NUS Master of Computing, General Track (full-time, August 2026 intake), who are choosing courses for Semester 2 of AY2026/27: a week-by-week timetable clash check, course cards, a Find by topic page that ranks courses by your answers with a visible points table, and rules shown with their sources.

> **Unofficial.** This is not an NUS or School of Computing site. Nobody at NUS has checked it. It can be wrong or out of date. Every rule it shows comes with a quote from a public page and a link to that page. Open the link and read the original before you act on it.

![The planner's week view for week 7 of a plan with IT5003, IT5100A, IT5100D and CS5242. The IT5100A and IT5100D Friday evening lectures are marked as a clash.](docs/assets/planner.png)

_The planner in week 7, for a plan of IT5003, IT5100A, IT5100D and CS5242, from the NUSMods snapshot of 3 Dec 2026. NUSMods lists the IT5100A and IT5100D lectures in the same Friday evening slot, and their week lists share week 7, so that week is marked._

| Course cards                                                                                                                                                   | Find by topic                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![The Courses page: a filter panel and course cards with class times, exam dates, topic tags and a link to NUSMods.](docs/assets/courses.png)                  | ![The Find by topic page with Machine learning and Deep learning ticked, and the ranked list showing the topic tags and the points behind each course.](docs/assets/quiz.png) |
| **Rules**                                                                                                                                                      | **Planner, dark theme**                                                                                                                                                       |
| ![The Rules page showing its first statement with the source link, where on the page, the quoted text opened and the date it was read.](docs/assets/rules.png) | ![The top of the planner in the dark theme: the first chosen course and the clash check naming the week and date of one clash.](docs/assets/planner-dark.png)                 |

## What it does

- **Planner.** Add the courses you are weighing and your own fixed commitments. The page compares class times week by week, picks a class for each lesson type that avoids a clash where one exists, and names any clash with its week and date. Beside the plan it shows plain counts next to the matching rule statements, and it does not decide whether a plan is allowed. A plan can be shared as a link.
- **Courses marked as taken.** Tick the IT50xx courses you took in Semester 1, or mark any course from the Planner's search or a course card. Marked courses are left out of the Planner's list of other courses and the ranked list on Find by topic unless you ask to see them, carry a Taken badge, and are counted apart from the plan beside the rules. If one is also in the plan, or NUSMods pairs it with a course in the plan, the Planner says so and shows the matching rule statement. The site knows nothing about grades, passes or exemptions, and the list is never put in a plan link.
- **Course cards.** One card per course in the snapshot: class times and exam date as NUSMods lists them, units, topic tags, sourced course notes where there are any, and a link to the course's page on NUSMods.
- **Find by topic.** Questions on topics, lecture time, final exam and days kept free, plus a level filter, and a ranked shortlist from your answers. The points table is printed on the page. Every course on the ranked list shows its topic tags and which answers it matched, which it missed and which the site has no data for. Courses with the same points share a position. The page used to be called the quiz, and old `#/quiz` links still open it.
- **Rules, with sources.** Statements about the degree, registration and the calendar. Each shows the public page it came from, where on that page, the quoted text and the date it was read. Statements where public pages disagree are marked.
- **Open questions.** Questions that the public pages this site read do not answer, each with where to look or whom to ask.

## What it does not do

- It does not read, count or summarise student reviews. Each course card links to the course's page on NUSMods, where the reviews are.
- It gives no advice. It does not say which courses to take, check prerequisites, or know whether a class has a place for you.
- No login, no account, no cookies, no analytics.
- It sends nothing anywhere. Your plan, the courses you mark as taken and your theme stay in this browser's `localStorage`, and your answers on Find by topic in `sessionStorage`. The page loads nothing from another site. A plan link you copy contains the plan itself, not the courses marked as taken. The About page links GitHub's note on what GitHub Pages records about visitors.

## Where the data comes from

| Data                           | Source                                                                                                                                                                                                                                | In this repo                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Class times, exam dates, units | The public NUSMods API. NUSMods says it is volunteer-run and that "We don't work for NUS".                                                                                                                                            | `public/data/catalogue.json`, written by `scripts/build-data.ts` |
| Rules and open questions       | Public NUS, School of Computing and Registrar pages, and NUSMods' own code and API, read on 3 Dec 2026. A few quote an archived copy of an older page, and some add this site's own comparison or check of its sources; each says so. | `src/data/facts.json`                                            |
| Calendar dates and holidays    | The NUS academic calendar for AY2026/27, held as statements in the fact base. One date, the eve of Chinese New Year, is this site's own arithmetic, and its statement says so.                                                        | `src/data/facts.json`, `src/lib/calendar.ts`                     |
| Topic tags                     | This site's own labels, chosen from each course's NUSMods description. A judgement, not data.                                                                                                                                         | `src/data/cards.json`                                            |

- Every NUSMods record is validated on the way in. If one fails, the data script stops without writing. The deploy workflow refreshes the snapshot on every push to `main` and once a day. GitHub turns that daily run off in a public repository after 60 days with no repository activity. If a refresh fails, the snapshot committed with the code ships, and the page shows its date.
- 67 statements come from 5 NUS pages that block automated readers. The author opened those pages in a browser and saved the text, every quote was checked word for word against it, and each of those statements says so. A page behind an NUS login is never quoted.

How the clash check, the fact base and Find by topic work: [docs/architecture.md](docs/architecture.md).

## Run it

Node.js 22 or later. From the repository root:

```bash
npm ci          # install the exact dependency versions
npm run dev     # local dev server
npm test        # Vitest suite
npm run build   # strict typecheck, then the production bundle in dist/
npm run data    # refetch the NUSMods snapshot (needs network)
```

`.github/workflows/ci.yml` runs typecheck, lint, format check, tests and build on every push and pull request to `main`. `.github/workflows/deploy.yml` refreshes the data, tests, builds and publishes to GitHub Pages.

## Proof

Counts are from the files in this repository on 3 Dec 2026. The deployed snapshot is refreshed daily, so the live site can differ.

| Claim                                                                                                           | File or command                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 532 tests in 29 files pass                                                                                      | `npm test`                                                                                                                              |
| Strict TypeScript, zero ESLint warnings, Prettier clean                                                         | `npm run typecheck`, `npm run lint`, `npm run format`                                                                                   |
| The clash search matches a brute-force search on 3,000 seeded random timetables                                 | `src/__tests__/clash.property.test.ts`                                                                                                  |
| 216 statements, each with at least one source URL and a quote                                                   | `node -p "require('./src/data/facts.json').facts.length"`, `src/__tests__/facts.test.ts`                                                |
| 8 statements are marked where sources disagree, each with at least two sources                                  | `node -p "require('./src/data/facts.json').facts.filter((f) => f.status === 'sources-conflict').length"`, `src/__tests__/facts.test.ts` |
| 45 open questions, each with where to look or ask                                                               | `node -p "require('./src/data/facts.json').openQuestions.length"`, `src/__tests__/facts.test.ts`                                        |
| 84 course notes, each tied to a course in the snapshot, with a quoted source                                    | `node -p "require('./src/data/facts.json').courseNotes.length"`, `src/__tests__/facts.test.ts`                                          |
| 126 courses in the committed snapshot                                                                           | `node -p "require('./public/data/catalogue.json').courses.length"`                                                                      |
| 88 of them listed for Semester 2                                                                                | `node -p "require('./public/data/catalogue.json').courses.filter((c) => c.offerings.some((o) => o.semester === 2)).length"`             |
| Topic tags for 126 courses                                                                                      | `node -p "require('./src/data/cards.json').cards.length"`                                                                               |
| Find by topic never scores a course above the maximum it prints                                                 | `src/__tests__/quiz.test.ts`                                                                                                            |
| A shared plan link is checked field by field, with tests for hostile and oversized links                        | `src/lib/plan.ts`, `src/__tests__/plan.test.ts`                                                                                         |
| The code makes one `fetch` call, for the site's own timetable file                                              | `grep -rn "fetch(" src`                                                                                                                 |
| Production builds carry a content security policy that allows only the site's own origin (`default-src 'self'`) | `npm run build`, then `grep -c Content-Security-Policy dist/index.html`                                                                 |
| 67 statements say they were read from the author's own browser                                                  | `node -p "require('./src/data/facts.json').facts.filter((f) => /author's own browser/.test(f.caveat)).length"`                          |

## How to report an error

Every page has a **Report an error** link in its footer, and every statement on the Rules page has its own. It opens a GitHub issue with the page filled in, and the statement too when the link sits on a statement. Add what is correct and a link to a public NUS, School of Computing or NUSMods page that says so. A report without a public source cannot be acted on. More in [CONTRIBUTING.md](CONTRIBUTING.md).

Keep the details of a security problem out of public issues: [SECURITY.md](SECURITY.md) says how to ask for a private channel.

## Licence

The code is under the [MIT licence](LICENSE). Timetable data belongs to its sources and is shown with attribution. Built by Khanna-Aman as a personal project. Not affiliated with, endorsed by or checked by the National University of Singapore.
