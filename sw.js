// Service worker: keeps a full copy of the app on the phone so it opens
// instantly and works with no signal.
//
// TO SHIP AN UPDATE: raise VERSION. Phones compare this file with their copy,
// and any difference makes them download everything below into a new cache.
// Forgetting to raise it means phones keep the old files.
//
// The full update flow is described in js/app.js, above watchForUpdates().
// Habit data lives in IndexedDB and is never touched here.

const VERSION = '1.3.0';
const CACHE = `pulse-v${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'test.html',
  'css/tokens.css',
  'css/base.css',
  'css/components.css',
  'fonts/SpaceGrotesk.woff2',
  'fonts/InterVariable.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/components/calendar.js',
  'js/components/confirm.js',
  'js/components/dom.js',
  'js/components/form.js',
  'js/components/glyphs.js',
  'js/components/note-sheet.js',
  'js/components/number-pad.js',
  'js/components/press.js',
  'js/components/reorder.js',
  'js/components/ring.js',
  'js/components/share.js',
  'js/components/sheet.js',
  'js/components/tab-bar.js',
  'js/components/toast.js',
  'js/db.js',
  'js/state.js',
  'js/ui/backup.js',
  'js/ui/day-sheet.js',
  'js/ui/detail.js',
  'js/ui/editor.js',
  'js/ui/export-sheet.js',
  'js/ui/habits.js',
  'js/ui/install-guide.js',
  'js/ui/overview.js',
  'js/ui/schedule-sheet.js',
  'js/ui/settings.js',
  'js/ui/templates.js',
  'js/ui/today.js',
  'js/utils/backup.js',
  'js/utils/dates.js',
  'js/utils/export-notes.js',
  'js/utils/options.js',
  'js/utils/schedule.js',
  'js/utils/tests.js',
];

// addAll is all or nothing: if one file fails, the old version stays in place.
// 'reload' skips the browser's own cache so we never store a stale file.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys
      .filter((key) => key.startsWith('pulse-v') && key !== CACHE)
      .map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// Sent by the "Update available" banner.
self.addEventListener('message', (event) => {
  if (event.data === 'take-over') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    if (request.mode === 'navigate') return (await cache.match('index.html')) ?? fetch(request);
    return fetch(request);
  })());
});
