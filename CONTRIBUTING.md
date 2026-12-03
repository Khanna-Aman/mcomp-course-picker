# Contributing to MComp Course Picker

The site is correct or silent: it states only what a public source says, names that source, and says "not known" where the data stops. Contributions are held to the same rule.

## Reporting a wrong fact

Use the "Report an error" link on the page. It opens an issue with the page and the statement filled in. Add what is correct and a link to a public NUS, School of Computing or NUSMods page that says so. Reports without a public source cannot be acted on.

## Local development

```bash
npm ci
npm run dev
```

## Checks (required before a pull request)

The same checks run in GitHub Actions (`.github/workflows/ci.yml`) on every pull request to `main` and every push to `main`:

```bash
npm run typecheck   # strict tsc --noEmit
npm run lint        # ESLint, zero warnings
npm run test        # Vitest: engine, parsers, Find by topic scoring, page tests
npm run build       # production Vite bundle
npm run format      # Prettier check
```

## Conventions

- **Pure logic in `src/lib/`.** The clash engine, the NUSMods validator, the plan-link parser, the calendar and the Find by topic scoring (`src/lib/quiz.ts`) are plain functions with unit tests. A change to `src/lib/clash.ts` must keep `src/__tests__/clash.property.test.ts` passing: it compares the search with a brute-force enumeration on 3,000 random timetables.
- **Facts carry their source.** A statement about the degree goes in `src/data/facts.json` with the public URL and a verbatim quote. Rows have no date of their own: the file's one `readOn` date is shown on every row, so a row added on a later date needs every row re-read or a per-row date. Nothing goes on the Rules page from memory. Pages never state a rule in their own words; they show the fact.
- **Attribute data.** Timetable statements say "NUSMods lists". The absence of an exam date is "No exam listed on NUSMods", not "no exam".
- **No reviews.** The site does not read, count, date, quote or summarise NUSMods course reviews, by hand or by script. Each course card links to the course's page on NUSMods, where the reviews are.
- **No placeholders or invented numbers.** No "coming soon", no percentages, no ratings.
- **No third-party requests.** No fonts, scripts, images or analytics from another origin. The content security policy enforces this in production builds.
- **Theme tokens only.** Every colour comes from `src/styles/tokens.css`, so light and dark both keep their contrast. The one exception is the print style in `src/styles/base.css`, which prints black on white.

## Refreshing the timetable snapshot

```bash
npm run data
```

The script fetches the public NUSMods API for AY2026/27, validates each record and rewrites `public/data/catalogue.json`. It stops without writing if any record fails. The deploy workflow runs it once a day. GitHub turns that daily run off in a public repository after 60 days with no repository activity.
