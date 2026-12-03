/**
 * Can this browser keep the plan between visits? The store saves the plan in
 * localStorage and carries on in memory when that fails (private mode, storage
 * switched off, storage full). The pages read the store's answer so they can
 * say which of the two is happening instead of promising a saved plan.
 */

const PROBE_KEY = 'mcp-probe';

type Store = Pick<Storage, 'setItem' | 'getItem' | 'removeItem'>;

export function storageWorks(storage?: Store): boolean {
  try {
    const target = storage ?? window.localStorage;
    target.setItem(PROBE_KEY, '1');
    const kept = target.getItem(PROBE_KEY) === '1';
    target.removeItem(PROBE_KEY);
    return kept;
  } catch {
    return false;
  }
}

/**
 * Writes `text` under `key`, or removes the key when `text` is null, and says
 * whether the browser really kept it. Removing an empty plan says nothing
 * about whether a later plan could be kept, so that case asks the probe too.
 */
export function saveText(key: string, text: string | null, storage?: Store): boolean {
  try {
    const target = storage ?? window.localStorage;
    if (text === null) {
      target.removeItem(key);
      return target.getItem(key) === null && storageWorks(target);
    }
    target.setItem(key, text);
    return target.getItem(key) === text;
  } catch {
    return false;
  }
}
