// Remembers every change you make, per TV, in your browser's storage.
// This is what powers the "Undo" buttons, even after you close the page.

const KEY = 'tv-debloater:history';

// Some browsers block storage for a site, and then even looking at
// localStorage throws an error. This gives back null instead.
export function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// A stand-in for localStorage that forgets everything when the page closes.
// The demo TV uses it, because the demo starts fresh every time.
export function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
}

export class History {
  constructor(storage = browserStorage()) {
    this.storage = storage;
  }

  #readAll() {
    try {
      return JSON.parse(this.storage?.getItem(KEY) || '{}');
    } catch {
      return {};
    }
  }

  #writeAll(all) {
    try {
      this.storage?.setItem(KEY, JSON.stringify(all));
    } catch {
      // Storage can be full or turned off. The app still works, it just
      // will not remember changes after a reload.
    }
  }

  // All changes for one TV, newest first.
  list(tv) {
    return (this.#readAll()[tv] || []).slice().reverse();
  }

  add(tv, entry) {
    const all = this.#readAll();
    all[tv] = [...(all[tv] || []), { ...entry, at: entry.at ?? Date.now() }];
    this.#writeAll(all);
  }

  // Forget the changes for one app, once it has been put back the way it was.
  forget(tv, id) {
    const all = this.#readAll();
    all[tv] = (all[tv] || []).filter((e) => e.id !== id);
    this.#writeAll(all);
  }

  // Forget only the newest change for one app. Used by the Undo button on a
  // pop up message, which undoes just that one change.
  forgetLast(tv, id) {
    const all = this.#readAll();
    const list = all[tv] || [];
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].id === id) {
        list.splice(i, 1);
        break;
      }
    }
    all[tv] = list;
    this.#writeAll(all);
  }

  clear(tv) {
    const all = this.#readAll();
    delete all[tv];
    this.#writeAll(all);
  }
}
