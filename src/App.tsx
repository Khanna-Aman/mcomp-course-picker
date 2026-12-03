import { useRef } from 'react';
import { SITE, reportUrl } from './config';
import { useCatalogue } from './hooks/useCatalogue';
import { useHashRoute } from './hooks/useHashRoute';
import { useRouteFocus } from './hooks/useRouteFocus';
import { useTheme } from './hooks/useTheme';
import type { Theme } from './hooks/useTheme';
import { dateStamp } from './lib/format';
import { dataNotice } from './lib/notices';
import { buildHash } from './lib/route';
import type { Route, View } from './lib/route';
import { StoreProvider } from './state/StoreProvider';
import { useStore } from './state/store';
import { About } from './views/About';
import { Courses } from './views/Courses';
import { Planner } from './views/Planner';
import { Quiz } from './views/Quiz';
import { Rules } from './views/Rules';

const NAV: { view: View; label: string }[] = [
  { view: 'planner', label: 'Planner' },
  { view: 'courses', label: 'Courses' },
  // Named for what the page does: "Quiz" and "Shortlist" read like a test and an already saved list.
  { view: 'shortlist', label: 'Find by topic' },
  { view: 'rules', label: 'Rules' },
  { view: 'about', label: 'About' },
];

const THEME_NEXT: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' };
const THEME_LABEL: Record<Theme, string> = { auto: 'Theme: system', light: 'Theme: light', dark: 'Theme: dark' };

function Masthead({ route }: { route: Route }) {
  const [theme, setTheme] = useTheme();
  return (
    <header className="masthead">
      <div className="title">
        <h1>
          <a href={buildHash('planner')}>{SITE.title}</a>
        </h1>
        <span className="tag">Unofficial</span>
        <span className="muted small">
          {SITE.acadYear} Semester {SITE.semester}
        </span>
      </div>
      <nav className="nav" aria-label="Sections">
        {NAV.map(({ view, label }) => (
          <a key={view} href={buildHash(view)} aria-current={route.view === view ? 'page' : undefined}>
            {label}
          </a>
        ))}
        <button type="button" className="button quiet small" onClick={() => setTheme(THEME_NEXT[theme])}>
          {THEME_LABEL[theme]}
        </button>
      </nav>
    </header>
  );
}

function Notice() {
  return (
    <div className="notice" role="note">
      Unofficial. Built by a student, not by NUS or the School of Computing. Check every rule against its linked source
      before you register. <a href={buildHash('about')}>How this site works</a>
    </div>
  );
}

/** Says so on every page when the timetable snapshot is old, or once the registration this site was built for is over. */
function DataNotice() {
  const { catalogue } = useStore();
  const notice = dataNotice(Date.now(), catalogue.generatedAt);
  if (!notice) return null;
  return (
    <div className="status warn site-notice" role="note" aria-label="Site notice">
      {notice.kind === 'retired' ? (
        <p>
          <strong>This site is no longer updated.</strong> It was built for {SITE.acadYear} Semester {SITE.semester}{' '}
          course registration. Its timetables, rules and dates may be out of date: check{' '}
          <a href="https://nusmods.com">NUSMods</a> and the NUS and School of Computing pages instead.
        </p>
      ) : (
        <p>
          <strong>
            {notice.fetched
              ? `The timetable snapshot is from ${notice.fetched}, more than ${SITE.staleAfterDays} days ago.`
              : 'The timetable snapshot has no readable date.'}
          </strong>{' '}
          The daily refresh from NUSMods may have stopped. Check class and exam times on{' '}
          <a href="https://nusmods.com">NUSMods</a> before you register.
        </p>
      )}
    </div>
  );
}

function Footer({ route }: { route: Route }) {
  const { catalogue, planSaved } = useStore();
  return (
    <footer className="footer">
      <p>
        Timetables and exam dates: NUSMods, fetched {dateStamp(catalogue.generatedAt)}. Rules: each one carries its own
        source and the date it was read.
      </p>
      <p>
        Found something wrong?{' '}
        {/* The page's name as the nav shows it, so a report from #/shortlist says "Find by topic". */}
        <a
          href={reportUrl(`the ${NAV.find((n) => n.view === route.view)?.label ?? route.view} page`)}
          rel="noopener noreferrer"
          target="_blank"
        >
          Report an error
        </a>
        .
      </p>
      <p>
        Not affiliated with, endorsed by or checked by the National University of Singapore.{' '}
        {planSaved
          ? 'Your plan stays in this browser.'
          : 'This browser is not letting the site save your plan or the courses you marked as taken, so they last until you close or reload this page.'}{' '}
        <a href={SITE.repoUrl}>Source code</a>
      </p>
    </footer>
  );
}

function CurrentView({ route }: { route: Route }) {
  switch (route.view) {
    case 'courses':
      return <Courses code={route.param} />;
    case 'rules':
      return <Rules anchor={route.param} />;
    case 'shortlist':
      return <Quiz />;
    case 'about':
      return <About />;
    default:
      return <Planner />;
  }
}

export function App() {
  const route = useHashRoute();
  const state = useCatalogue();
  const main = useRef<HTMLElement>(null);
  useRouteFocus(route, main);

  return (
    <>
      <Notice />
      <div className="shell">
        {state.status === 'ready' ? (
          <StoreProvider catalogue={state.catalogue} route={route}>
            <Masthead route={route} />
            <DataNotice />
            <main id="main" ref={main}>
              <CurrentView route={route} />
            </main>
            <Footer route={route} />
          </StoreProvider>
        ) : (
          <>
            <Masthead route={route} />
            <main id="main" ref={main}>
              {state.status === 'loading' ? (
                <p className="muted" role="status">
                  Loading the timetable snapshot.
                </p>
              ) : (
                <div className="status clash" role="alert">
                  <p>
                    <strong>The timetable data did not load.</strong> {state.message} Reload the page, or check the
                    timetable on <a href="https://nusmods.com">nusmods.com</a> directly.
                  </p>
                </div>
              )}
            </main>
          </>
        )}
      </div>
    </>
  );
}
