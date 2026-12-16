// Backing up, restoring and the gentle reminder on Today.
import { h } from '../components/dom.js';
import { glyph } from '../components/glyphs.js';
import { openSheet } from '../components/sheet.js';
import { shareFiles } from '../components/share.js';
import { showToast } from '../components/toast.js';
import * as state from '../state.js';
import { addDays, formatDMY } from '../utils/dates.js';
import { backupDue, backupText, daysWithoutBackup, readBackup } from '../utils/backup.js';

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Must be called straight from a tap, or iOS won't open the share sheet. */
export async function exportBackup() {
  const today = state.getToday();
  const data = state.snapshot();
  const file = new File([backupText(data, today)], `pulse-backup-${today}.json`, { type: 'application/json' });
  const result = await shareFiles([file]);
  if (result === 'cancelled') return false; // so it doesn't count as a backup
  state.updateSettings({ lastExportDate: today, reminderHiddenUntil: null });
  showToast(result === 'shared' ? 'Backup saved' : 'Backup downloaded');
  return true;
}

/** Asks for a file, then shows what's in it before anything changes. */
export function chooseBackup(onRestored) {
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.addEventListener('change', async () => {
    const [file] = input.files;
    input.remove();
    if (!file) return;
    try {
      preview(readBackup(await file.text()), onRestored);
    } catch (err) {
      openSheet({
        title: 'Can’t restore this file',
        content: (close) => h('div', { class: 'stack' }, h('p', {}, err.message),
          h('p', { class: 'muted' }, 'Your habits on this device haven’t changed.'),
          h('button', { class: 'btn', type: 'button', onclick: close }, 'OK')),
      });
    }
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.append(input); // iOS ignores a file picker that isn't on the page
  input.click();
}

function summary(title, { habits, entries }) {
  const dates = entries.map((e) => e.date).sort();
  return h('section', { class: 'summary' },
    h('h3', { class: 'label' }, title),
    h('p', {}, `${count(habits.length, 'habit')}, ${count(entries.length, 'logged day')}`),
    dates.length > 0 && h('p', { class: 'muted' }, `${formatDMY(dates[0])} to ${formatDMY(dates.at(-1))}`),
    habits.length > 0 && h('p', { class: 'muted' }, [...habits].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => x.name).join(', ')));
}

function preview(data, onRestored) {
  const current = state.snapshot();
  const replacing = current.habits.length > 0;
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  openSheet({
    title: 'Restore this backup?',
    content: (close) => h('div', { class: 'stack' },
      summary(`Backup from ${formatDMY(data.exportedOn)}`, data),
      replacing && summary('On this device now', current),
      replacing && h('p', {}, 'Restoring replaces everything on this device with the backup. The two are not combined.'),
      error,
      h('button', {
        class: `btn ${replacing ? 'btn-danger' : 'btn-primary'}`, type: 'button',
        onclick: async (e) => {
          const button = e.currentTarget;
          button.disabled = true;
          try {
            const { undo } = await state.replaceAll({ habits: data.habits, entries: data.entries, settings: data.settings });
            close();
            onRestored?.();
            showToast('Backup restored', { ms: 15000, ...(replacing ? { action: 'Undo', onAction: undo } : {}) });
          } catch (err) {
            console.error(err);
            button.disabled = false;
            error.textContent = 'The backup couldn’t be saved, so nothing was changed. Close and reopen Pulse, then try again.';
            error.hidden = false;
          }
        },
      }, replacing ? 'Replace with backup' : 'Restore backup'),
      h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancel')),
  });
}

/** The card on Today, or null when no reminder is needed. */
export function backupReminder() {
  const settings = state.getSettings();
  const today = state.getToday();
  const { habits } = state.snapshot();
  if (!backupDue(settings, habits, today)) return null;
  const days = daysWithoutBackup(settings, habits, today);
  const card = h('section', { class: 'card glass reminder' },
    h('p', {}, settings.lastExportDate ? `Your last backup was ${days} days ago.` : 'Your habits haven’t been backed up yet.'),
    h('p', { class: 'hint' }, 'iPhone can clear app storage, so keep a recent copy in Files.'),
    h('div', { class: 'row-2' },
      h('button', {
        class: 'btn btn-small', type: 'button', onclick: () => {
          state.updateSettings({ reminderHiddenUntil: addDays(today, 7) });
          card.remove();
        },
      }, 'Later'),
      h('button', {
        class: 'btn btn-small btn-primary', type: 'button', onclick: async () => { if (await exportBackup()) card.remove(); },
      }, glyph('share', 18), 'Back up')));
  return card;
}

/** The Your data card in Settings. */
export function dataCard() {
  const card = h('section', { class: 'card glass stack' });
  const protection = h('p', { class: 'hint' }, 'Checking storage protection…');
  const draw = () => {
    const data = state.snapshot();
    const { lastExportDate } = state.getSettings();
    card.replaceChildren(
      h('p', { class: 'label' }, 'Your data'),
      h('div', {},
        h('p', {}, `${count(data.habits.length, 'habit')}, ${count(data.entries.length, 'logged day')}`),
        h('p', { class: 'muted' }, lastExportDate ? `Last backup ${formatDMY(lastExportDate)}` : 'No backup yet')),
      h('button', {
        class: 'btn btn-primary', type: 'button', disabled: !data.habits.length,
        onclick: async () => { if (await exportBackup()) draw(); },
      }, glyph('share', 20), 'Back up everything'),
      h('button', { class: 'btn', type: 'button', onclick: () => chooseBackup() }, 'Restore from a backup'),
      protection,
      h('p', { class: 'hint' }, 'Everything stays on this device. Deleting the Pulse icon deletes it, so save a backup to Files first.'));
  };
  draw();
  storageProtection().then((message) => { protection.textContent = message; });
  return card;
}

// ---------------------------------------------------------------- storage

/** Asks the browser not to clear our data. iOS decides by itself, silently. */
export async function requestProtection() {
  try {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.();
  } catch { /* Settings shows the result either way */ }
}

async function storageProtection() {
  if (!navigator.storage?.persisted) return 'Storage protection: not available in this version of iOS. Back up regularly.';
  await requestProtection();
  return await navigator.storage.persisted().catch(() => false)
    ? 'Storage protection: on. iOS should not clear your data by itself.'
    : 'Storage protection: off. iOS may clear your data if space runs low, so back up regularly.';
}
