// The app's memory while it is open. Screens read from here and call the
// functions below to change things; they never talk to storage directly.
//
// Changes apply in memory straight away (so taps feel instant) and are then
// saved. Anything can listen with on(), which is where a future feature such
// as notifications could hook in.
//
// Events: 'entry' { habitId, date }, 'habits', 'settings', 'day', 'error',
// and 'replaced' when a backup has been restored

import * as db from './db.js';
import { todayISO } from './utils/dates.js';
import { addScheduleChange, isComplete } from './utils/schedule.js';

let habits = [];
let settings = { ...db.DEFAULT_SETTINGS };
let entriesByHabit = new Map(); // habitId -> Map(date -> entry)
let today = todayISO(settings.timezone);

const listeners = new Map();
export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event).delete(fn);
}
const emit = (event, detail) => listeners.get(event)?.forEach((fn) => fn(detail));

const save = (promise) => promise.catch((err) => {
  console.error('Pulse could not save', err);
  emit('error', err);
});

// ---------------------------------------------------------------- reading

export const load = async () => use(await db.loadAll());

function use(data) {
  habits = data.habits;
  settings = data.settings;
  entriesByHabit = new Map();
  data.entries.forEach((e) => entriesFor(e.habitId).set(e.date, e));
  today = todayISO(settings.timezone);
}

const bySort = (a, b) => a.sortOrder - b.sortOrder;
export const activeHabits = () => habits.filter((h) => !h.archived).sort(bySort);
export const archivedHabits = () => habits.filter((h) => h.archived).sort(bySort);
export const getHabit = (id) => habits.find((h) => h.id === id);
export const getSettings = () => settings;
export const getToday = () => today;

export function entriesFor(habitId) {
  if (!entriesByHabit.has(habitId)) entriesByHabit.set(habitId, new Map());
  return entriesByHabit.get(habitId);
}
export const getEntry = (habitId, date) => entriesFor(habitId).get(date);

/** Everything, in the shape a backup needs. */
export const snapshot = () => ({
  habits, settings, entries: [...entriesByHabit.values()].flatMap((byDate) => [...byDate.values()]),
});

/** Replaces everything. Storage goes first, so a failure changes nothing. */
export async function replaceAll(data) {
  const previous = snapshot();
  const swap = async ({ habits: h, entries, settings: s }) => {
    const next = { habits: h, entries, settings: s };
    await db.replaceAll(next);
    use(next);
    emit('replaced');
  };
  await swap(data);
  return { undo: () => save(swap(previous)) };
}

/** Call when the app wakes up: moves on to the new day if midnight passed. */
export function refreshDay() {
  const now = todayISO(settings.timezone);
  if (now === today) return;
  today = now;
  emit('day');
}

// ---------------------------------------------------------------- logging

function writeEntry(habitId, date, entry) {
  const id = `${habitId}:${date}`; // one entry per habit per day
  if (entry) {
    entriesFor(habitId).set(date, entry);
    save(db.putEntry(entry));
  } else {
    entriesFor(habitId).delete(date);
    save(db.deleteEntry(id));
  }
  emit('entry', { habitId, date });
}

/**
 * Sets the day's total. Zero removes the entry.
 * extra can hold { variant }, the session type (such as Upper or Lower).
 * Returns { justCompleted, undo }, where undo() puts back exactly what was there.
 */
export function setValue(habitId, date, value, extra = {}) {
  const habit = getHabit(habitId);
  const previous = getEntry(habitId, date);
  // Rounding stops 0.1 + 0.2 showing as 0.30000000000000004.
  const clean = Math.max(0, Math.round(value * 100) / 100);
  const next = clean > 0 ? {
    ...previous,
    ...extra,
    id: `${habitId}:${date}`, habitId, date, value: clean, timestamp: Date.now(),
  } : null;
  writeEntry(habitId, date, next);
  return {
    justCompleted: !isComplete(habit, date, previous) && isComplete(habit, date, next),
    undo: () => { if (getHabit(habitId)) writeEntry(habitId, date, previous); },
  };
}

export function addValue(habitId, date, amount) {
  return setValue(habitId, date, (getEntry(habitId, date)?.value ?? 0) + amount);
}

/** Sets a day's total and note together, as the calendar's day sheet does. */
export function saveDay(habitId, date, value, note, variant = null) {
  const previous = getEntry(habitId, date);
  const clean = Math.max(0, Math.round(value * 100) / 100);
  const trimmed = note.trim();
  writeEntry(habitId, date, clean > 0 ? {
    id: `${habitId}:${date}`, habitId, date, value: clean, timestamp: Date.now(),
    ...(trimmed ? { note: trimmed } : {}),
    ...(variant ? { variant } : {}),
  } : null);
  return { undo: () => { if (getHabit(habitId)) writeEntry(habitId, date, previous); } };
}

export function setNote(habitId, date, text) {
  const entry = getEntry(habitId, date);
  if (!entry) return;
  const { note, ...rest } = entry;
  const trimmed = text.trim();
  writeEntry(habitId, date, trimmed ? { ...rest, note: trimmed } : rest);
}

// ---------------------------------------------------------------- habits

const newId = () => crypto.randomUUID?.()
  ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** fields: { name, label, icon, colour, pattern, type, unit, promptForNote, schedule, target } */
export function createHabits(list) {
  let order = Math.max(-1, ...habits.map((h) => h.sortOrder));
  const created = list.map(({ schedule, target, ...fields }) => ({
    ...fields,
    id: newId(),
    scheduleHistory: [{ schedule, target, effectiveFrom: today }],
    createdAt: Date.now(),
    archived: false,
    sortOrder: (order += 1),
  }));
  habits = [...habits, ...created];
  save(db.putHabits(created));
  emit('habits');
}

function replaceHabit(next) {
  habits = habits.map((h) => (h.id === next.id ? next : h));
  save(db.putHabits([next]));
  emit('habits');
}

/** change is null, or { schedule, target, effectiveFrom, effectiveTo? } */
export function updateHabit(id, fields, change) {
  const habit = getHabit(id);
  const scheduleHistory = change
    ? addScheduleChange(habit.scheduleHistory, change, today)
    : habit.scheduleHistory;
  replaceHabit({ ...habit, ...fields, scheduleHistory });
}

/** Only a change that hasn't started can be removed, so the past is safe. */
export function removeUpcomingChange(id, item) {
  if (item.effectiveFrom <= today) return;
  const habit = getHabit(id);
  replaceHabit({ ...habit, scheduleHistory: habit.scheduleHistory.filter((x) => x !== item) });
}

export const setArchived = (id, archived) => replaceHabit({ ...getHabit(id), archived });

export function removeHabit(id) {
  habits = habits.filter((h) => h.id !== id);
  entriesByHabit.delete(id);
  save(db.deleteHabit(id));
  emit('habits');
}

/** ids: the active habits in their new order. */
export function reorder(ids) {
  const changed = ids.map((id, sortOrder) => ({ ...getHabit(id), sortOrder }));
  const byId = new Map(changed.map((h) => [h.id, h]));
  habits = habits.map((h) => byId.get(h.id) ?? h);
  save(db.putHabits(changed));
  emit('habits');
}

// ---------------------------------------------------------------- settings

export function updateSettings(patch) {
  settings = { ...settings, ...patch };
  save(db.putSettings(settings));
  emit('settings');
  refreshDay();
}
