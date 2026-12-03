# Security Policy

## Architecture and attack surface

MComp Course Picker is a static site: HTML, CSS, JavaScript and one JSON file (the timetable snapshot) served from GitHub Pages. The rules and topic tags are built into the JavaScript. There is no server, database, account, cookie, analytics script or API key.

| Control                     | Implementation                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No backend, no secrets**  | Nothing is uploaded. A plan is kept in `localStorage` (`mcp-plan`), the theme in `localStorage` (`mcp-theme`) and quiz answers in `sessionStorage` (`mcp-quiz`), all on the reader's device.                                                                                                                                                                                                 |
| **No third-party requests** | The page loads nothing from another origin: system fonts, no CDN, no embeds. The only outbound traffic is a link the reader clicks.                                                                                                                                                                                                                                                          |
| **Untrusted input**         | A shared plan arrives in the URL. `src/lib/plan.ts` validates it field by field (course-code and class-number patterns, 12 courses, 8 blocks, 96 pins, 40-character labels with control and bidirectional-override characters removed), with tests for hostile and oversized links. Text is rendered by React, never as HTML. A plan from a link never replaces a saved plan without asking. |
| **Content Security Policy** | Injected into production builds by `vite.config.ts` as a `<meta>` tag: `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`, `connect-src 'self'`, `font-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. GitHub Pages cannot set custom response headers, so header-only directives such as `frame-ancestors` are not available. |
| **Build-time data**         | `scripts/build-data.ts` reads the public NUSMods API, validates every record (`src/lib/normalize.ts`) and refuses to write a partial or sharply smaller snapshot.                                                                                                                                                                                                                            |
| **CI/CD least privilege**   | Workflows use `permissions: contents: read` (the deploy job has only `pages: write` and `id-token: write`), commit-SHA-pinned actions, `persist-credentials: false`, concurrency groups and timeouts.                                                                                                                                                                                        |

## Reporting a vulnerability

Please keep the details of a security finding out of public issues.

1. Open a [public issue](../../issues/new) titled "Security contact request". Say only that you have a security finding and ask for a private way to send it. Do not include steps, code or any other detail of the problem.
2. Send the details, with steps to reproduce, only once a private channel has been agreed in that issue.

GitHub's private vulnerability reporting works only on repositories where the owner has turned it on. If this repository's [Security tab](../../security) shows a **Report a vulnerability** button, you can use that instead.

A wrong fact on the site (a rule, a date, a timetable) is not a vulnerability: use the "Report an error" link on the page, which opens a prefilled issue.
