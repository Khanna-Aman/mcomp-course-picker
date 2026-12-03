import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { EMPTY_PLAN, encodePlan, planIsEmpty } from '../../lib/plan';
import type { Plan } from '../../lib/plan';
import { buildHash } from '../../lib/route';
import { useStore } from '../../state/store';

function planLink(plan: Plan): string {
  return window.location.origin + window.location.pathname + buildHash('planner', null, encodePlan(plan));
}

async function copyText(text: string): Promise<boolean> {
  try {
    // The clipboard is missing on pages served without HTTPS and can be refused by the browser.
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

interface Props {
  /** False when this browser is not letting the site keep the plan between visits. */
  saves: boolean;
}

/** Section G: a link that carries the plan, a print button and a reset with an inline confirmation. */
export function ShareReset({ saves }: Props) {
  const { plan, update, taken } = useStore();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState('');
  /** The link that was last copied. "Link copied" is only true while the plan still matches it. */
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [focusAfter, setFocusAfter] = useState<'keep' | 'clear' | 'heading' | null>(null);

  const empty = planIsEmpty(plan);
  const link = useMemo(() => planLink(plan), [plan]);

  useEffect(() => {
    if (focusAfter === null) return;
    if (focusAfter === 'keep') keepRef.current?.focus();
    else if (focusAfter === 'clear') clearRef.current?.focus();
    else headingRef.current?.focus();
    setFocusAfter(null);
  }, [focusAfter]);

  // A question about a plan that has since been emptied elsewhere on the page must not come back later.
  useEffect(() => {
    if (empty) setConfirming(false);
  }, [empty]);

  const copy = async () => {
    if (await copyText(link)) {
      setCopied(link);
      setSaid('');
      return;
    }
    setCopied(null);
    linkRef.current?.focus();
    linkRef.current?.select();
    setSaid('This browser did not allow copying. The link is selected in the box: copy it from there.');
  };

  const print = () => {
    try {
      window.print();
    } catch {
      setSaid('This browser did not open its print dialog. Use the print command in its menu.');
    }
  };

  const cancel = () => {
    setConfirming(false);
    setFocusAfter('clear');
  };

  const parts = [
    plan.courses.length > 0 ? plural(plan.courses.length, 'course', 'courses') : '',
    plan.blocks.length > 0 ? plural(plan.blocks.length, 'block', 'blocks') : '',
  ].filter(Boolean);

  return (
    <section className="pl-section no-print" aria-labelledby="pl-share-heading">
      <div className="pl-head">
        <h3 id="pl-share-heading" ref={headingRef} tabIndex={-1}>
          Share, print or reset
        </h3>
      </div>

      {empty ? (
        <p className="muted">
          There is nothing to share yet. Add a course or a block and a link to the plan appears here.
        </p>
      ) : (
        <>
          <div className="pl-share">
            <div className="pl-field pl-field-grow">
              <label className="pl-label" htmlFor={`${id}-link`}>
                Link to this plan
              </label>
              <input
                id={`${id}-link`}
                ref={linkRef}
                className="pl-input code"
                type="text"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
            </div>
            <button type="button" className="button primary pl-action" onClick={copy}>
              Copy a link to this plan
            </button>
            <button type="button" className="button pl-action" onClick={print}>
              Print
            </button>
          </div>
          <p className="small muted">
            Opening the link on another device loads this plan there. Nothing is uploaded: the plan travels inside the
            link. The link carries your courses, the classes you pinned, lessons left out of the check and your blocks
            with their labels, so anyone with the link can read them. It does not carry the courses you marked as taken.{' '}
            {saves
              ? 'Apart from the link, the plan is saved only in this browser.'
              : 'This browser is not letting the site save the plan, so the link is the only copy.'}
          </p>
        </>
      )}

      <p className="small" role="status">
        {copied !== null && copied === link && !empty ? 'Link copied.' : said}
      </p>

      {!empty && (
        <div className="pl-reset">
          {confirming ? (
            <div
              className="status clash pl-confirm"
              role="group"
              aria-labelledby={`${id}-confirm`}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  cancel();
                }
              }}
            >
              <p id={`${id}-confirm`}>
                Clear {parts.join(' and ')} from {saves ? 'this browser' : 'this page'}? There is no undo, unless you
                have saved a link.{taken.length > 0 ? ' Courses marked as taken stay marked.' : ''}
              </p>
              <div className="row">
                <button
                  type="button"
                  className="button pl-action"
                  onClick={() => {
                    update(() => EMPTY_PLAN);
                    setConfirming(false);
                    setCopied(null);
                    setSaid('Plan cleared.');
                    setFocusAfter('heading');
                  }}
                >
                  Yes, clear my plan
                </button>
                <button type="button" ref={keepRef} className="button primary pl-action" onClick={cancel}>
                  Keep my plan
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              ref={clearRef}
              className="button pl-action"
              onClick={() => {
                setConfirming(true);
                setSaid('');
                setFocusAfter('keep');
              }}
            >
              Clear my plan
            </button>
          )}
        </div>
      )}
    </section>
  );
}
