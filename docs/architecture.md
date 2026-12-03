# Architecture

MComp Course Picker is a static site. Three data files are prepared ahead of time, everything else runs in the reader's browser, and nothing is sent anywhere.

```mermaid
flowchart LR
  subgraph Build["Build time (GitHub Actions, daily)"]
    API["NUSMods API v2<br/>moduleList + modules/CODE"] --> BD["scripts/build-data.ts"]
    BD -->|"validate every record<br/>(src/lib/normalize.ts)"| CAT["public/data/catalogue.json"]
  end
  subgraph Curated["Written by hand-run tooling"]
    PAGES["Public NUS, SoC, Registrar pages"] --> FACTS["src/data/facts.json<br/>statement + URL + quote, one read date"]
    DESC["NUSMods course descriptions"] --> CARDS["src/data/cards.json<br/>code + topic tags"]
  end
  subgraph Browser["Browser"]
    CAT --> STORE["StoreProvider<br/>catalogue + cards + plan + taken"]
    CARDS --> STORE
    FACTS --> RULES["Rules, plan counts, course notes"]
    STORE --> ENGINE["src/lib/clash.ts"]
    ENGINE --> FIT["src/lib/fit.ts<br/>plain-words verdicts"]
    FIT --> VIEWS["Planner / Courses / Find by topic"]
    STORE <--> LS[("localStorage<br/>mcp-plan, mcp-taken")]
  end
```

## The clash engine (`src/lib/clash.ts`)

A course has lesson types; each lesson type has classes; a student attends exactly one class per lesson type. The engine picks one class per lesson type so that no two lessons overlap.

- **Overlap** is same day, overlapping clock times and at least one shared teaching week. Weeks are a 13-bit mask, so the test is one `AND`. This is what lets two half-semester courses share an evening, and what lets a clash be reported as "week 7 only".
- **Search** is a depth-first walk over lesson groups, fewest options first, trying the option that adds the fewest overlaps first. It stops at the first clash-free assignment. When none exists it returns the assignment with the fewest overlapping pairs, then the fewest clashing weeks, so the page can name exactly what collides.
- **Never hide a clash.** A lesson with no usable week list is treated as meeting every week and the result is marked `approximate`. A pin on a class that no longer exists is reported in `unknownPins` and that lesson type is checked with every class open. A node limit bounds the search; if it is ever hit, `searchComplete` is false and the page says so.
- **Exams** are compared separately as time intervals. A missing or invalid duration is taken as two hours and flagged.

`src/__tests__/clash.property.test.ts` compares the search with a brute-force enumeration of every class choice on 3,000 seeded random timetables, on both the overlap count and the clash-week tie-break.

## The timetable snapshot (`scripts/build-data.ts`, `src/lib/normalize.ts`)

The NUSMods API is public and unversioned, so every record is validated on the way in: semester numbers, HHMM times, week numbers 1 to 13, exam instants with an explicit time zone. One bad record stops the build. The script also refuses to write a catalogue that lost more than a tenth of its courses, Semester 2 courses or lessons against the file it would replace, or that lacks a core course. When the script stops, the deploy ships the snapshot committed with the code, not the last one published: a refreshed file is never committed back, so the fallback can be older than what was live the day before. The page shows the date of whichever snapshot it has. `generatedAt` is the age of the oldest record used, not the time the script ran.

## The fact base (`src/data/facts.json`, `src/lib/facts.ts`)

Every statement about the degree, registration and the calendar is a row: statement, public URL, where on the page and a verbatim quote. The date read is one `readOn` field for the whole file, shown on every row; rows carry no date of their own. Rows from pages the tooling could read were written from the sources by one pass and re-read against the live source by an independent second pass; statements the second pass could not confirm were narrowed or dropped. A completeness critic then read those rows as a student would, and its findings (scope, attribution, tensions between statements) were applied and re-verified.

Five NUS pages (Registrar, Finance and CourseReg) block automated readers. The author opened them in a browser and saved the text. Rows from those pages were written from the saved text, every quote was checked as an exact substring of it, and each row's caveat says how the page was read. These rows were added after the completeness critic's read-through. A later pass cross-checked them against every other row, and against each other. A page that needs an NUS login is pointed to and never quoted.

Pages never state a rule in their own words. The Rules page renders the rows. The planner shows plain counts from the plan (`src/lib/plancounts.ts`) beside the relevant row, fetched by id, and does not rule on whether a plan is allowed. Where a count could be read as meeting a rule (Units per semester, essential courses, the capstone), the row's own scope line is shown under it too. When the student has marked courses as taken, the Units, IT50xx, level-4000 and Industry Readiness counts are split into marked as taken, this plan and together (`takenSplit`, a course in both added once); the Units-per-semester row stays on the plan alone. Units for a taken course are the ones the snapshot lists for its code now, and a taken code the snapshot does not hold adds none. A course that is both marked as taken and in the plan is named (`alsoInPlan`) beside the row on retaking a passed course, with no ruling of the site's own. Pairs that NUSMods lists as another code for each other, or that one course's preclusion text names, are read across the plan and the taken list together, and shown when at least one of the two is in the plan. A course with its own exam-date row (`EXAM_DATE_FACTS` in `src/lib/facts.ts`) shows that row beside its exam in the planner and on its card; the exam check still uses the NUSMods date only. Questions with no public answer are listed as open, with where to ask.

## Calendar (`src/lib/calendar.ts`)

NUSMods numbers teaching weeks and gives no dates. The Monday of each teaching week and the holidays inside the teaching weeks were read from the NUS academic calendar PDF and are listed as rows in the fact base. Two dates are the site's own arithmetic, each with `listed: false`: the calendar gives an end time for classes on Chinese New Year eve but prints no date for the eve, so the day before Chinese New Year is marked as that; and it says "The following Monday will be a public holiday" against Sunday 7 February 2027 without printing that Monday's date. The planner uses them to print real dates and to mark a lesson that falls on a listed holiday.

## The plan (`src/lib/plan.ts`, `src/state/`)

A plan is course codes, pinned classes, skipped lesson types and the student's own busy blocks. It is stored in `localStorage` and can be encoded into the URL to share. A URL is untrusted input: every field is validated against a pattern and a limit, labels are cleaned of control and bidirectional-override characters, and a plan arriving in a link is adopted only when nothing is saved in the browser; otherwise the reader is asked.

The courses the student marked as taken in an earlier semester are a separate list of course codes under their own `localStorage` key (`mcp-taken`, written by `encodeTaken`). Nothing that reads or writes a plan touches it: it is never put in a share link, and adopting or refusing a plan from a link leaves it as it is. It is read back with `decodeTaken`, which keeps only codes of the course-code pattern, each once, up to 30 (`MAX_TAKEN`). When another tab changes the key, the open page takes that copy (a `storage` event), so marking a course in one tab does not undo a mark made in another. The site stores nothing else about these courses: no grade, no pass, no exemption. The list does four things: it leaves those courses out of the planner's list of other courses and the ranked list on Find by topic (each page names them and can show them), it names a course that is also in the plan or that NUSMods pairs with a course in the plan, it puts a Taken badge on the course wherever it is shown, and it splits the plan counts.

## Course cards and reviews (`src/data/cards.json`, `src/lib/cards.ts`)

A card is a course code and the topic tags this site chose from the course's NUSMods description; the first tag is the main topic. Nothing else is stored. The site does not read, count, date or summarise NUSMods course reviews. Each course card carries one link to the course's page on NUSMods (`nusmodsCourseUrl`), where the reviews are.

## Find by topic (`src/lib/quiz.ts`, `src/views/Quiz.tsx`)

The page was once called the quiz; the code keeps that name. Its address is `#/shortlist`, after the ranked list it builds, and the old `#/quiz` address opens the same page (`ALIASES` in `src/lib/route.ts`; the address bar keeps `#/quiz`). A fixed points table over topics (from the topic tags), lecture time, a listed final exam and days kept free (from the NUSMods timetable). Each answer adds its points when a course matches, and the result lists every reason as matched, missed or no data. Missing data never scores. The maximum a course can reach is computed from the answers, and a test asserts no course exceeds it. Courses marked as taken are left out of the list before it is ranked, unless the student asks to see them; no course's points change either way.

## Deployment

`deploy.yml` runs on every push to `main` and once a day: refresh the snapshot, typecheck, test, build, publish to GitHub Pages. GitHub turns the daily run off in a public repository after 60 days with no repository activity.

Nobody maintains the site, so two notices (`src/lib/notices.ts`) are worked out in the reader's browser from the clock, with no rebuild: every page warns when the snapshot is more than `SITE.staleAfterDays` days old (3), and from `SITE.retiredFrom` (Wed 27 Jan 2027, the day after the last Semester 2 registration date the site lists) every page says the site is no longer updated, in place of the snapshot warning. A snapshot with no readable date counts as old.

The site uses hash routes and a relative base path, so it works from any path on a static host. A content security policy is injected into production builds as a `<meta>` tag (`default-src 'self'`); the page loads nothing from another origin.
