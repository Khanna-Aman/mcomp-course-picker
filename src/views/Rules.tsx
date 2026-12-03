import { useEffect, useId, useMemo, useState } from 'react';
import { ReportLink } from '../components/ReportLink';
import { SourceList } from '../components/SourceList';
import { useFacts } from '../hooks/useFacts';
import type { Fact, FactFile, OpenQuestion } from '../lib/facts';
import { dateStamp } from '../lib/format';
import { buildHash } from '../lib/route';
import { countFacts, factDomId, resolveAnchor, sectionDomId, sectionViews } from './rules/logic';
import type { SectionView } from './rules/logic';
import '../styles/rules.css';

function FactCard({ fact, file, target }: { fact: Fact; file: FactFile; target: boolean }) {
  const headingId = `${factDomId(fact.id)}-h`;
  const related = fact.seeAlso
    .map((id) => file.facts.find((f) => f.id === id))
    .filter((f): f is Fact => f !== undefined);
  return (
    <article id={factDomId(fact.id)} className={`ru-fact${target ? ' ru-target' : ''}`} aria-labelledby={headingId}>
      <header className="ru-fact-head">
        <h4 id={headingId} tabIndex={-1}>
          {fact.topic}
        </h4>
        {fact.core ? <span className="tag">Affects registration</span> : null}
        {fact.status === 'sources-conflict' ? <span className="tag ru-conflict">Sources disagree</span> : null}
      </header>
      <p className="ru-statement">{fact.statement}</p>
      {fact.caveat ? (
        <p className="ru-caveat">
          <span className="ru-label">Scope and limits</span> {fact.caveat}
        </p>
      ) : null}
      <SourceList sources={fact.sources} />
      <footer className="ru-fact-foot small muted">
        <span>Read {dateStamp(`${file.readOn}T00:00:00+08:00`)}</span>
        {related.length > 0 ? (
          <span>
            See also:{' '}
            {related.map((r, i) => (
              <span key={r.id}>
                {i > 0 ? ', ' : ''}
                <a href={buildHash('rules', r.id)}>{r.topic}</a>
              </span>
            ))}
          </span>
        ) : null}
        <a href={buildHash('rules', fact.id)}>Link to this</a>
        <ReportLink where={`the Rules page, "${fact.topic}"`} claim={fact.statement} />
      </footer>
    </article>
  );
}

function OpenQuestions({ items }: { items: OpenQuestion[] }) {
  if (items.length === 0) return null;
  return (
    <details className="ru-open">
      <summary>Not answered by any public page this site could read ({items.length})</summary>
      <ul>
        {items.map((q) => (
          <li key={q.question}>
            <p className="ru-question">{q.question}</p>
            {q.why ? <p className="small muted">Why it matters: {q.why}</p> : null}
            {q.where ? <p className="small">Where to look or ask: {q.where}</p> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

interface SectionProps {
  view: SectionView;
  file: FactFile;
  targetId: string | null;
  /** A search is active: show every match, core or not. */
  forceOpen: boolean;
}

function Section({ view, file, targetId, forceOpen }: SectionProps) {
  const targetInDetail = view.detail.some((f) => f.id === targetId);
  const [open, setOpen] = useState(false);
  const shown = open || forceOpen || targetInDetail;
  const headingId = `${sectionDomId(view.key)}-h`;
  return (
    <section id={sectionDomId(view.key)} className="ru-section" aria-labelledby={headingId}>
      <h3 id={headingId} tabIndex={-1}>
        {view.title}
      </h3>
      {view.core.map((f) => (
        <FactCard key={f.id} fact={f} file={file} target={f.id === targetId} />
      ))}
      {view.detail.length > 0 && !forceOpen && !targetInDetail ? (
        <button type="button" className="button ru-more" aria-expanded={shown} onClick={() => setOpen(!open)}>
          {shown ? 'Hide' : 'Show'} {view.detail.length} more in {view.title}
        </button>
      ) : null}
      {shown ? view.detail.map((f) => <FactCard key={f.id} fact={f} file={file} target={f.id === targetId} />) : null}
      <OpenQuestions items={view.open} />
    </section>
  );
}

export function Rules({ anchor }: { anchor: string | null }) {
  const facts = useFacts();
  const [search, setSearch] = useState('');
  const searchId = useId();
  const file = facts.status === 'ready' ? facts.file : null;
  const views = useMemo(() => (file ? sectionViews(file, search) : []), [file, search]);
  const all = useMemo(() => (file ? sectionViews(file, '') : []), [file]);
  const target = useMemo(() => (file ? resolveAnchor(file, anchor) : { kind: 'none' as const }), [file, anchor]);
  const targetId = target.kind === 'fact' ? target.fact.id : null;

  // Follow a link to one fact or one section: scroll to it and move focus to its heading.
  useEffect(() => {
    if (target.kind === 'none') return undefined;
    const id = target.kind === 'fact' ? `${factDomId(target.fact.id)}-h` : `${sectionDomId(target.key)}-h`;
    const frame = window.requestAnimationFrame(() => {
      const heading = document.getElementById(id);
      if (!heading) return;
      heading.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  if (facts.status === 'loading') {
    return (
      <p className="muted" role="status">
        Loading the rules and their sources.
      </p>
    );
  }
  if (!file) {
    return (
      <div className="status clash" role="alert">
        <p>
          <strong>The rules file did not load.</strong> Reload the page. The programme page is at{' '}
          <a href="https://www.comp.nus.edu.sg/programmes/pg/mcomp-gen/">comp.nus.edu.sg</a>.
        </p>
      </div>
    );
  }

  const readOn = dateStamp(`${file.readOn}T00:00:00+08:00`);
  const total = countFacts(all);
  const shownCount = countFacts(views);
  const searching = search.trim() !== '';

  return (
    <>
      <header className="stack">
        <h2>Rules, with their sources</h2>
        <div className="status warn">
          <p>
            <strong>These are not this site's rules.</strong> Most statements repeat what a public NUS, School of
            Computing or NUSMods page said on {readOn}, with a link and the quoted text. Some quote an archived copy of
            an older page, or include this site's own comparison or check of its sources, and say so. Pages change, and
            some are written for another intake or another kind of student: open the link and read the original before
            you act on it. Where public pages disagree, or say nothing, this page says so.
          </p>
        </div>
      </header>

      {/* The search comes first: on a phone it is the fastest way to a rule. */}
      <div className="ru-search">
        <label htmlFor={searchId}>Search the statements</label>
        <input
          id={searchId}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="for example: level 4000, drop, IT5003"
          autoComplete="off"
        />
        <p className="small muted" role="status" aria-live="polite">
          {searching
            ? `${shownCount} of ${total} statements match.`
            : 'Statements that affect registration are shown first in each section.'}
        </p>
      </div>

      <nav className="ru-nav" aria-label="Rule sections">
        <ul>
          {all.map((s) => (
            <li key={s.key}>
              <a href={buildHash('rules', sectionDomId(s.key))}>{s.title}</a>
              <span className="muted small"> {s.core.length + s.detail.length}</span>
            </li>
          ))}
        </ul>
      </nav>

      <p className="muted small">
        {total} statements and {file.openQuestions.length} open questions. Statements from pages this site could read
        were written from the source and then re-read against it in a second, independent pass. Some NUS pages block
        automated readers: those were read from the author's own browser, each statement taken from them says so, and
        its quotes were checked word for word against the saved page text instead.
      </p>

      {views.length === 0 ? (
        <p>No statement matches that search. This site may not have a sourced answer.</p>
      ) : (
        views.map((v) => <Section key={v.key} view={v} file={file} targetId={targetId} forceOpen={searching} />)
      )}
    </>
  );
}
