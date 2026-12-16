// The only file that touches storage. To move Pulse to a different store
// later, replace this file and keep the same exported functions.

const DB_NAME = 'pulse';

// The layout of the stores themselves. Only raise this to add or change a store.
const DB_VERSION = 1;

// Raise this and add a step to MIGRATIONS whenever the shape of the data changes.
export const SCHEMA_VERSION = 2;

export const DEFAULT_SETTINGS = {
  id: 'app',
  accent: 'cyan',
  motion: 'system', // 'system' | 'reduce' | 'full'
  timezone: 'Australia/Sydney',
  lastExportDate: null,
  reminderHiddenUntil: null, // set by Later on the backup reminder
  setupDone: false,
  schemaVersion: SCHEMA_VERSION,
};

// MIGRATIONS[n] turns version n data into version n + 1. Each receives and
// returns { habits, entries, settings }. Restored backups take the same path.
const MIGRATIONS = {
  // Version 2 added session types. The Training habit from the starter list
  // gets Upper and Lower; days already logged stay as they are.
  1: (data) => ({
    ...data,
    habits: data.habits.map((habit) => (
      habit.type === 'check' && !habit.variants && habit.name.trim().toLowerCase() === 'training'
        ? { ...habit, variants: ['Upper', 'Lower'] }
        : habit)),
  }),
};

export function migrate(data) {
  let version = data.settings.schemaVersion ?? 1;
  if (version > SCHEMA_VERSION) throw new Error('This data was made by a newer version of Pulse.');
  let next = data;
  while (version < SCHEMA_VERSION) {
    next = MIGRATIONS[version](next);
    version += 1;
  }
  return { ...next, settings: { ...next.settings, schemaVersion: SCHEMA_VERSION } };
}

let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('habits', { keyPath: 'id' });
        const entries = db.createObjectStore('entries', { keyPath: 'id' });
        entries.createIndex('habitId', 'habitId');
        entries.createIndex('date', 'date');
        db.createObjectStore('settings', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // iOS can drop the connection while the app is in the background.
      // Forgetting it here means the next call opens a fresh one.
      db.onclose = () => { opening = null; };
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((err) => { opening = null; throw err; });
  return opening;
}

async function attempt(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const result = work(tx);
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Storage failed'));
  });
}

// One retry on a fresh connection covers the iOS dropped-connection case.
async function run(stores, mode, work) {
  try { return await attempt(stores, mode, work); }
  catch {
    opening = null;
    return attempt(stores, mode, work);
  }
}

export async function loadAll() {
  const requests = await run(['habits', 'entries', 'settings'], 'readonly', (tx) => ({
    habits: tx.objectStore('habits').getAll(),
    entries: tx.objectStore('entries').getAll(),
    settings: tx.objectStore('settings').get('app'),
  }));
  const stored = {
    habits: requests.habits.result,
    entries: requests.entries.result,
    settings: { ...DEFAULT_SETTINGS, ...requests.settings.result },
  };
  const before = stored.settings.schemaVersion;
  const data = migrate(stored);
  if (before !== SCHEMA_VERSION) {
    await run(['habits', 'entries', 'settings'], 'readwrite', (tx) => {
      data.habits.forEach((h) => tx.objectStore('habits').put(h));
      data.entries.forEach((e) => tx.objectStore('entries').put(e));
      tx.objectStore('settings').put(data.settings);
    });
  }
  return data;
}

export const putHabits = (habits) => run(['habits'], 'readwrite', (tx) => {
  habits.forEach((h) => tx.objectStore('habits').put(h));
});

/** Swaps everything for a restored backup. If any part fails, none of it happens. */
export const replaceAll = ({ habits, entries, settings }) => run(['habits', 'entries', 'settings'], 'readwrite', (tx) => {
  for (const store of ['habits', 'entries', 'settings']) tx.objectStore(store).clear();
  habits.forEach((h) => tx.objectStore('habits').put(h));
  entries.forEach((e) => tx.objectStore('entries').put(e));
  tx.objectStore('settings').put(settings);
});

/** Deletes a habit and everything logged against it, all or nothing. */
export const deleteHabit = (id) => run(['habits', 'entries'], 'readwrite', (tx) => {
  tx.objectStore('habits').delete(id);
  const cursorRequest = tx.objectStore('entries').index('habitId').openCursor(IDBKeyRange.only(id));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (cursor) { cursor.delete(); cursor.continue(); }
  };
});

export const putEntry = (entry) => run(['entries'], 'readwrite', (tx) => { tx.objectStore('entries').put(entry); });
export const deleteEntry = (id) => run(['entries'], 'readwrite', (tx) => { tx.objectStore('entries').delete(id); });
export const putSettings = (settings) => run(['settings'], 'readwrite', (tx) => { tx.objectStore('settings').put(settings); });
