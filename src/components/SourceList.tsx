import { hostOf } from '../lib/facts';
import type { Source } from '../lib/facts';
import { ExternalLink } from './ExternalLink';

/**
 * The public pages behind one statement: a link and where to look on the page,
 * with the quoted text one click away. Quotes are verbatim source text.
 */
export function SourceList({ sources, label = 'Sources' }: { sources: readonly Source[]; label?: string }) {
  if (sources.length === 0) return null;
  return (
    <div className="sources">
      <span className="sources-label">{label}</span>
      <ol className="sources-list">
        {sources.map((s, i) => (
          <li key={`${s.url}-${i}`}>
            <ExternalLink href={s.url}>{hostOf(s.url) || 'source'}</ExternalLink>
            {s.locator ? <span className="muted">, {s.locator}</span> : null}
            {s.quote ? (
              <details className="sources-quote">
                <summary>Quoted text</summary>
                <blockquote cite={s.url}>{s.quote}</blockquote>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
