// The backup file: making it, and checking one before it's restored.
// A file can be damaged, edited by hand or not a backup at all, so nothing is
// trusted: every field is checked and rebuilt, and any problem stops the
// restore before existing data is touched.
import { migrate, DEFAULT_SETTINGS } from '../db.js';
import { addDays, diffDays, todayISO } from './dates.js';
import { COLOURS, PATTERNS } from './options.js';

const FORMAT = 'pulse-backup';
const REMIND_AFTER_DAYS = 30;

export function backupText({ habits, entries, settings }, today) {
  return JSON.stringify({ format: FORMAT, exportedOn: today, settings, habits, entries }, null, 1);
}

/** Days since the last backup, or since the first habit if there never was one. */
export function daysWithoutBackup(settings, habits, today) {
  if (!habits.length) return 0;
  const since = settings.lastExportDate
    ?? todayISO(settings.timezone, new Date(Math.min(...habits.map((h) => h.createdAt))));
  return Math.max(0, diffDays(since, today));
}

export const backupDue = (settings, habits, today) => daysWithoutBackup(settings, habits, today) >= REMIND_AFTER_DAYS
  && !(settings.reminderHiddenUntil > today);

// ---------------------------------------------------------------- reading

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v;
const isPositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const text = (v) => (typeof v === 'string' ? v : '');

function check(ok, what) {
  if (!ok) throw new Error(`This backup is damaged (${what}), so nothing was changed.`);
}

function readSchedule(s) {
  if (s?.kind === 'daily') return { kind: 'daily' };
  if (s?.kind === 'weekly' && Number.isInteger(s.times) && s.times >= 1 && s.times <= 7) return { kind: 'weekly', times: s.times };
  if (s?.kind === 'weekdays' && Array.isArray(s.days) && s.days.length
    && s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return { kind: 'weekdays', days: [...new Set(s.days)].sort() };
  return check(false, 'a schedule can’t be read');
}

function readHabit(h, index) {
  check(h && typeof h === 'object' && text(h.id) && text(h.name).trim(), 'a habit has no name');
  check(['check', 'count', 'duration'].includes(h.type), `the type of “${h.name}”`);
  check(Array.isArray(h.scheduleHistory) && h.scheduleHistory.length, `the schedule of “${h.name}”`);
  return {
    id: h.id,
    name: h.name,
    label: text(h.label),
    icon: text(h.icon) || 'glyph:pulse',
    colour: COLOURS.includes(h.colour) ? h.colour : 'cyan',
    pattern: PATTERNS.includes(h.pattern) ? h.pattern : 'grid',
    type: h.type,
    unit: text(h.unit),
    promptForNote: h.promptForNote === true,
    // Left out when missing, so upgrading an older backup can still add it.
    ...(Array.isArray(h.variants) ? { variants: h.variants.filter((v) => text(v).trim()).slice(0, 4) } : {}),
    scheduleHistory: h.scheduleHistory.map((item) => {
      check(isDate(item?.effectiveFrom) && (item.effectiveTo === undefined || isDate(item.effectiveTo)), `the schedule dates of “${h.name}”`);
      check(isPositive(item.target), `the target of “${h.name}”`);
      return {
        schedule: readSchedule(item.schedule), target: item.target, effectiveFrom: item.effectiveFrom,
        ...(item.effectiveTo ? { effectiveTo: item.effectiveTo } : {}),
      };
    }),
    createdAt: isPositive(h.createdAt) ? h.createdAt : Date.now(),
    archived: h.archived === true,
    sortOrder: Number.isFinite(h.sortOrder) ? h.sortOrder : index,
  };
}

function readEntry(e) {
  check(e && typeof e === 'object' && text(e.habitId) && isDate(e.date) && isPositive(e.value), 'a logged day can’t be read');
  return {
    id: `${e.habitId}:${e.date}`, habitId: e.habitId, date: e.date, value: e.value,
    timestamp: Number.isFinite(e.timestamp) ? e.timestamp : 0,
    ...(text(e.note) ? { note: e.note } : {}),
    ...(text(e.variant) ? { variant: e.variant } : {}),
  };
}

function readSettings(s, exportedOn) {
  let { timezone } = DEFAULT_SETTINGS;
  try { if (text(s.timezone)) { todayISO(s.timezone); timezone = s.timezone; } } catch { /* unknown zone: keep Sydney */ }
  return {
    ...DEFAULT_SETTINGS,
    accent: COLOURS.includes(s.accent) ? s.accent : DEFAULT_SETTINGS.accent,
    motion: ['system', 'reduce', 'full'].includes(s.motion) ? s.motion : DEFAULT_SETTINGS.motion,
    timezone,
    setupDone: true,
    lastExportDate: exportedOn,
    schemaVersion: s.schemaVersion,
  };
}

/** Returns { habits, entries, settings, exportedOn }, or throws a readable Error. */
export function readBackup(fileText) {
  let raw;
  try { raw = JSON.parse(fileText); } catch { raw = null; }
  if (raw?.format !== FORMAT) throw new Error('That isn’t a Pulse backup. Choose a file named pulse-backup, ending in .json.');
  check(Array.isArray(raw.habits) && Array.isArray(raw.entries) && raw.settings && isDate(raw.exportedOn), 'part of the file is missing');
  check(Number.isInteger(raw.settings.schemaVersion) && raw.settings.schemaVersion >= 1, 'its version is missing');

  const habits = raw.habits.map(readHabit);
  const ids = new Set(habits.map((h) => h.id));
  check(ids.size === habits.length, 'a habit appears twice');
  const entries = raw.entries.map(readEntry);
  check(entries.every((e) => ids.has(e.habitId)), 'a logged day belongs to a missing habit');
  check(new Set(entries.map((e) => e.id)).size === entries.length, 'a day appears twice');

  // Brings a backup from an older version of Pulse up to date.
  return { ...migrate({ habits, entries, settings: readSettings(raw.settings, raw.exportedOn) }), exportedOn: raw.exportedOn };
}
