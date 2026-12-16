// Startup, moving between tabs, and app updates.
import { h } from './components/dom.js';
import { createTabBar } from './components/tab-bar.js';
import { showToast } from './components/toast.js';
import * as state from './state.js';
import { renderToday } from './ui/today.js';
import { renderOverview } from './ui/overview.js';
import { renderHabits } from './ui/habits.js';
import { renderDetail } from './ui/detail.js';
import { requestProtection } from './ui/backup.js';
import { showInstallGuide } from './ui/install-guide.js';
import { renderSettings } from './ui/settings.js';
import { openTemplates } from './ui/templates.js';

const SCREENS = { today: renderToday, overview: renderOverview, habits: renderHabits, settings: renderSettings, detail: renderDetail };
const app = document.getElementById('app');
const tabs = createTabBar((id) => go(id));
const pattern = document.getElementById('pattern');
let current = { id: null, params: {} };
let tab = 'today'; // the tab a detail screen was opened from, and returns to
let cleanup = null;

function go(id, params = {}) {
  cleanup?.();
  if (id !== 'detail') tab = id;
  current = { id, params };
  const root = h('main', { class: `screen scroll${id === 'detail' ? ' is-detail' : ''}` });
  app.querySelector('main')?.remove();
  app.prepend(root);
  tabs.select(tab);
  applyColour();
  cleanup = SCREENS[id](root, { go, params, back: () => go(tab) }) ?? null;
}

/**
 * The whole app is tinted by one colour, --accent. A habit's own screen swaps
 * in that habit's colour; css/base.css animates the change both ways.
 */
function applyColour() {
  const habit = current.id === 'detail' && state.getHabit(current.params.habitId);
  const colour = habit ? habit.colour : state.getSettings().accent;
  document.documentElement.style.setProperty('--accent', `var(--c-${colour})`);
  if (habit) pattern.dataset.pattern = habit.pattern;
  pattern.classList.toggle('is-on', Boolean(habit));
}

const systemReduce = matchMedia('(prefers-reduced-motion: reduce)');
function applySettings() {
  const { motion } = state.getSettings();
  const reduce = motion === 'reduce' || (motion === 'system' && systemReduce.matches);
  document.documentElement.dataset.motion = reduce ? 'reduce' : 'full';
  applyColour();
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
  state.on('habits', () => { if (current.id === 'today') go('today'); else applyColour(); });
  state.on('day', () => { if (current.id !== 'settings') go(current.id, current.params); });
  state.on('replaced', () => { applySettings(); go('today'); });
  state.on('error', () => showToast('That change couldn’t be saved. Close and reopen Pulse, then try again.', { ms: 12000 }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) state.refreshDay(); });
  setInterval(state.refreshDay, 30000);
  requestProtection();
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

// Opened from the Home Screen icon? Safari keeps separate data for its own tabs,
// so logging there by mistake would split your history in two.
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const CONTINUE = 'pulse-continue-in-browser'; // remembered until the tab closes

if (installed || sessionStorage.getItem(CONTINUE)) start();
else showInstallGuide(app, () => { sessionStorage.setItem(CONTINUE, '1'); start(); });
watchForUpdates().catch((err) => console.warn('Offline support is unavailable', err));
