// Startup, moving between tabs, and app updates.
import { h } from './components/dom.js';
import { createTabBar } from './components/tab-bar.js';
import { showToast } from './components/toast.js';
import * as state from './state.js';
import { renderToday } from './ui/today.js';
import { renderOverview } from './ui/overview.js';
import { renderHabits } from './ui/habits.js';
import { renderSettings } from './ui/settings.js';
import { openTemplates } from './ui/templates.js';

const SCREENS = { today: renderToday, overview: renderOverview, habits: renderHabits, settings: renderSettings };
const app = document.getElementById('app');
const tabs = createTabBar((id) => go(id));
let current = null;
let cleanup = null;

function go(id) {
  cleanup?.();
  const root = h('main', { class: 'screen scroll' });
  app.querySelector('main')?.remove();
  app.prepend(root);
  cleanup = SCREENS[id](root, { go }) ?? null;
  current = id;
  tabs.select(id);
}

const systemReduce = matchMedia('(prefers-reduced-motion: reduce)');
function applySettings() {
  const { accent, motion } = state.getSettings();
  const reduce = motion === 'reduce' || (motion === 'system' && systemReduce.matches);
  document.documentElement.dataset.motion = reduce ? 'reduce' : 'full';
  document.documentElement.style.setProperty('--accent', `var(--c-${accent})`);
}

async function start() {
  try {
    await state.load();
  } catch (err) {
    console.error(err);
    app.append(h('main', { class: 'screen' }, h('div', { class: 'empty' },
      h('h2', {}, 'Pulse can’t open its storage'),
      h('p', { class: 'muted' }, 'Close the app fully and open it again. Private browsing can also cause this.'))));
    return;
  }
  applySettings();
  app.append(tabs.el);
  go('today');
  if (!state.getSettings().setupDone && !state.activeHabits().length) openTemplates({ firstRun: true });

  systemReduce.addEventListener('change', applySettings);
  state.on('settings', applySettings);
  state.on('habits', () => { if (current === 'today') go('today'); });
  state.on('day', () => { if (current !== 'settings') go(current); });
  state.on('error', () => showToast('That change couldn’t be saved. Close and reopen Pulse, then try again.', { ms: 12000 }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) state.refreshDay(); });
  setInterval(state.refreshDay, 30000);
}

// ---------------------------------------------------------------- updates
//
// 1. The browser re-downloads sw.js and compares it with the installed one.
// 2. If it differs (the VERSION line changed), the new one downloads every
//    file into its own cache, then waits. The old version keeps running.
// 3. We show the banner. Tapping it tells the new one to take over, and once
//    it has, the page reloads onto the new files.
async function watchForUpdates() {
  if (!('serviceWorker' in navigator)) return;
  let reloading = false;
  let accepted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Also fires on first install, when there is nothing to reload for.
    if (!accepted || reloading) return;
    reloading = true;
    location.reload();
  });

  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const offer = () => {
    if (!reg.waiting || !navigator.serviceWorker.controller || document.querySelector('.update')) return;
    document.getElementById('banners').append(h('button', {
      class: 'update', type: 'button', onclick: (e) => {
        accepted = true;
        e.currentTarget.textContent = 'Updating…';
        if (reg.waiting) reg.waiting.postMessage('take-over');
        else location.reload();
      },
    }, 'Update available, tap to reload'));
  };
  offer();
  reg.addEventListener('updatefound', () => {
    reg.installing?.addEventListener('statechange', offer);
  });
  // iPhone apps stay open in the background for days, so check on return too.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}

start();
watchForUpdates().catch((err) => console.warn('Offline support is unavailable', err));
