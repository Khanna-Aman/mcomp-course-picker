import '@testing-library/jest-dom';
import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Web storage for the tests. Under Node 26, window.localStorage inside jsdom
 * is Node's own (undefined unless Node is started with a storage file) and
 * window.sessionStorage is Node's process-wide one, so the jsdom stores are
 * missing. When they are, each test gets a fresh store in memory for both.
 * Where jsdom's own stores are there, they are emptied before each test.
 */

type StorageName = 'localStorage' | 'sessionStorage';
const NAMES: readonly StorageName[] = ['localStorage', 'sessionStorage'];

/** A Storage that keeps its items in memory, as a browser does for one page. */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

/** A Storage on which every call throws, as in a browser that blocks site data. */
export function refusingStorage(): Storage {
  const refuse = (): never => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };
  return {
    get length(): number {
      return refuse();
    },
    clear: refuse,
    getItem: refuse,
    key: refuse,
    removeItem: refuse,
    setItem: refuse,
  };
}

/**
 * Puts a refusing storage in place of window.localStorage (or sessionStorage)
 * for the rest of the test. It is undone after each test.
 */
export function refuseStorage(name: StorageName = 'localStorage'): void {
  vi.stubGlobal(name, refusingStorage());
}

function isJsdomStorage(name: StorageName): boolean {
  try {
    const storage: unknown = window[name];
    return Object.prototype.toString.call(storage) === '[object Storage]';
  } catch {
    return false;
  }
}

const missing = NAMES.filter((name) => !isJsdomStorage(name));
const stores = new Map<StorageName, Storage>(missing.map((name) => [name, memoryStorage()]));
for (const name of missing) {
  Object.defineProperty(window, name, {
    configurable: true,
    enumerable: true,
    get: () => stores.get(name),
  });
}

beforeEach(() => {
  for (const name of NAMES) {
    if (stores.has(name)) stores.set(name, memoryStorage());
    else window[name].clear();
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});
