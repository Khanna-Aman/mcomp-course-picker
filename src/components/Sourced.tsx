import { useFacts } from '../hooks/useFacts';
import { buildHash } from '../lib/route';

/**
 * One statement from the fact file, by id, with a link to its row on the Rules
 * page. Renders nothing until the fact file has loaded, or if the id is not in it.
 * With `caveat`, the row's own scope line follows, as on the Rules page: use it
 * where a count beside the statement could be read as meeting it.
 */
export function Sourced({ id, caveat = false }: { id: string; caveat?: boolean }) {
  const facts = useFacts();
  if (facts.status !== 'ready') return null;
  const fact = facts.byId.get(id);
  if (!fact) return null;
  return (
    <>
      <p className="fact-line">
        {/* Some rows are this site's own comparison of sources, so the label does not say "a public page says". */}
        <span className="sources-label">From the Rules page</span> {fact.statement}{' '}
        {/* Several of these sit on one page and go to different facts, so each name carries its topic. */}
        <a href={buildHash('rules', fact.id)} aria-label={`Source and quoted text: ${fact.topic}`}>
          Source and quoted text
        </a>
      </p>
      {caveat && fact.caveat ? (
        <p className="fact-line">
          <span className="sources-label">Scope and limits</span> {fact.caveat}
        </p>
      ) : null}
    </>
  );
}
