// Every rule about when a habit is due and how it is judged lives here.
// These are pure functions: no storage and no clock, so they are easy to test.
//
// Shapes used:
//   schedule: { kind: 'daily' }
//           | { kind: 'weekdays', days: [0..6] }   0 = Monday
//           | { kind: 'weekly', times: 1..7 }
//   history entry: { schedule, target, effectiveFrom, effectiveTo? }
//   entries: Map of date -> entry, for ONE habit

import { addDays, weekdayOf, weekDates, startOfWeek, DAY_SHORT } from './dates.js';

// ---------------------------------------------------------------- history

/**
 * The history entry in force on a date, or null if the habit had not started.
 *
 * Among the entries covering the date, the one that started most recently
 * wins. A temporary schedule therefore sits "on top of" the usual one, and
 * when its effectiveTo passes, the usual one shows through again by itself.
 */
export function activeOn(habit, date) {
  let best = null;
  for (const item of habit.scheduleHistory) {
    if (item.effectiveFrom > date) continue;
    if (item.effectiveTo && item.effectiveTo < date) continue;
    // >= so that, for equal start dates, the one added later wins.
    if (!best || item.effectiveFrom >= best.effectiveFrom) best = item;
  }
  return best;
}

export const targetOn = (habit, date) => activeOn(habit, date)?.target ?? 1;

/**
 * Returns a new history with a change added. Refuses to touch the past.
 * A second open-ended edit with the same start date replaces the first, so
 * changing your mind twice in a day doesn't leave clutter behind.
 */
export function addScheduleChange(history, change, today) {
  if (change.effectiveFrom < today) throw new Error('Schedule changes can start today or later.');
  if (change.effectiveTo && change.effectiveTo < change.effectiveFrom) {
    throw new Error('The end date must be on or after the start date.');
  }
  const item = { schedule: change.schedule, target: change.target, effectiveFrom: change.effectiveFrom };
  if (change.effectiveTo) item.effectiveTo = change.effectiveTo;
  const kept = history.filter((old) => !(
    old.effectiveFrom === item.effectiveFrom
    && (old.effectiveTo || null) === (item.effectiveTo || null)
  ));
  return [...kept, item];
}

export function sameSchedule(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'weekly') return a.times === b.times;
  if (a.kind === 'weekdays') return [...a.days].sort().join() === [...b.days].sort().join();
  return true;
}

export function describeSchedule(schedule) {
  if (schedule.kind === 'daily') return 'Every day';
  if (schedule.kind === 'weekly') {
    return schedule.times === 1 ? 'Once a week' : `${schedule.times} times a week`;
  }
  const days = [...schedule.days].sort();
  const key = days.join('');
  if (key === '0123456') return 'Every day';
  if (key === '01234') return 'Mon to Fri';
  if (key === '56') return 'Weekends';
  return days.map((d) => DAY_SHORT[d]).join(', ');
}

// ---------------------------------------------------------------- one day

export function isComplete(habit, date, entry) {
  if (!entry) return false;
  return entry.value >= (habit.type === 'check' ? 1 : targetOn(habit, date));
}

/** 0 to 1, for drawing a ring. */
export function progressOf(habit, date, entry) {
  if (!entry) return 0;
  if (habit.type === 'check') return entry.value >= 1 ? 1 : 0;
  return Math.min(1, entry.value / targetOn(habit, date));
}

/**
 * How a habit should appear on a given day.
 *   due       show it in the main list
 *   weekDone  an "X times per week" habit whose target was already met on
 *             OTHER days. It stays in the main list on the day it is met, so
 *             it doesn't jump away under your thumb.
 */
export function dayStatus(habit, date, entries) {
  const active = activeOn(habit, date);
  const status = { due: false, weekDone: false, week: null };
  if (!active || habit.archived) return status;
  const { schedule } = active;
  if (schedule.kind === 'daily') status.due = true;
  if (schedule.kind === 'weekdays') status.due = schedule.days.includes(weekdayOf(date));
  if (schedule.kind === 'weekly') {
    const doneDates = weekDates(date).filter((d) => isComplete(habit, d, entries.get(d)));
    const others = doneDates.filter((d) => d !== date).length;
    status.week = { done: doneDates.length, times: schedule.times };
    status.weekDone = others >= schedule.times;
    status.due = !status.weekDone;
  }
  return status;
}

// ---------------------------------------------------------------- periods

/**
 * Cuts a habit's life into the units it is judged by, oldest first:
 *   - daily / weekday schedules: one period per scheduled day
 *   - "X times per week": one period per Monday-to-Sunday week
 * Days that weren't scheduled produce nothing at all, which is why skipping
 * Tuesday can't break a Wed/Fri streak.
 *
 * If a weekly schedule covers only part of a week (the habit began on a
 * Thursday, or the schedule changed mid-week) the number needed is scaled
 * down and rounded down. If that gives zero, the part-week is ignored.
 *
 * state is 'done', 'missed' or 'open'. 'open' means today, or this week, is
 * not finished yet, so it must not count as a miss.
 */
export function buildPeriods(habit, entries, today) {
  const starts = habit.scheduleHistory.map((s) => s.effectiveFrom).sort();
  if (!starts.length) return [];
  const periods = [];
  for (let monday = startOfWeek(starts[0]); monday <= today; monday = addDays(monday, 7)) {
    // Weekly days are collected per distinct target number, so a change from
    // 3x to 5x mid-week is judged as two fair part-weeks.
    const weekly = new Map();
    for (const date of weekDates(monday)) {
      const active = activeOn(habit, date);
      if (!active) continue;
      const { schedule } = active;
      if (schedule.kind === 'weekly') {
        if (!weekly.has(schedule.times)) weekly.set(schedule.times, []);
        weekly.get(schedule.times).push(date);
        continue;
      }
      if (date > today) continue;
      if (schedule.kind === 'weekdays' && !schedule.days.includes(weekdayOf(date))) continue;
      const done = isComplete(habit, date, entries.get(date));
      periods.push({
        unit: 'day', dates: [date], done: done ? 1 : 0, needed: 1,
        state: done ? 'done' : date === today ? 'open' : 'missed',
      });
    }
    for (const [times, dates] of weekly) {
      if (dates[0] > today) continue;
      const needed = Math.floor((times * dates.length) / 7);
      const done = dates.filter((d) => isComplete(habit, d, entries.get(d))).length;
      const over = dates[dates.length - 1] < today;
      periods.push({
        unit: 'week', dates, done, needed, times,
        state: needed === 0 ? 'ignored' : done >= needed ? 'done' : over ? 'missed' : 'open',
      });
    }
  }
  return periods;
}

/**
 * Current and best streak, in the unit of the schedule in force today.
 * 'open' and 'ignored' periods neither add to a streak nor break it.
 * Days and weeks can't be added together, so if a habit moves between a
 * day-based and a week-based schedule, a new streak begins at the switch.
 */
export function streaks(habit, entries, today) {
  const active = activeOn(habit, today);
  const unit = active?.schedule.kind === 'weekly' ? 'week' : 'day';
  let run = 0;
  let best = 0;
  for (const period of buildPeriods(habit, entries, today)) {
    if (period.state === 'ignored' || period.state === 'open') continue;
    if (period.unit !== unit || period.state === 'missed') run = 0;
    else run += 1;
    best = Math.max(best, run);
  }
  return { current: run, best, unit };
}

/**
 * Completion rate over the last `days` days, ending today.
 * Returns { rate: 0..1 or null when nothing was scheduled, done, expected }.
 *
 * Day periods count 1 each. A week counts for `times` sessions, scaled to the
 * part of it inside the window and already elapsed; extra sessions in one week
 * can't hide a miss in another. Today only counts once it's done.
 */
export function completionRate(habit, entries, today, days) {
  const from = addDays(today, -(days - 1));
  let done = 0;
  let expected = 0;
  for (const period of buildPeriods(habit, entries, today)) {
    if (period.unit === 'day') {
      if (period.dates[0] < from || period.state === 'open') continue;
      expected += 1;
      done += period.done;
      continue;
    }
    const todayDone = isComplete(habit, today, entries.get(today));
    const elapsed = period.dates.filter((d) => d < today || (d === today && todayDone));
    const inWindow = elapsed.filter((d) => d >= from);
    if (!inWindow.length) continue;
    const weight = (period.times * inWindow.length) / 7;
    const ratio = Math.min(1, period.done / ((period.times * elapsed.length) / 7));
    expected += weight;
    done += weight * ratio;
  }
  return { rate: expected ? done / expected : null, done, expected };
}

// ---------------------------------------------------------------- calendar

export const startDate = (habit) => habit.scheduleHistory.map((s) => s.effectiveFrom).sort()[0];

/**
 * How one calendar day should look:
 *   'future' | 'before' (habit hadn't started)
 *   'done' | 'partial' (some progress, target not met)
 *   'missed' | 'open' (due today, not done yet)
 *   'off' (nothing was required: an unscheduled day, or an unlogged day under
 *          an "X times per week" schedule, where no single day is ever missed)
 */
export function calendarState(habit, date, entry, today) {
  if (date > today) return 'future';
  const active = activeOn(habit, date);
  if (!active) return 'before';
  if (isComplete(habit, date, entry)) return 'done';
  if (entry) return 'partial';
  const { schedule } = active;
  const required = schedule.kind === 'daily'
    || (schedule.kind === 'weekdays' && schedule.days.includes(weekdayOf(date)));
  if (!required) return 'off';
  return date === today ? 'open' : 'missed';
}

// ---------------------------------------------------------------- overview

/**
 * Done and planned for the whole Monday-to-Sunday week containing `date`,
 * including days still to come. Extra sessions beyond the plan don't count,
 * so one busy habit can't cover for another in the combined ring.
 */
export function weekTotals(habit, entries, date) {
  const weekly = new Map();
  let done = 0;
  let planned = 0;
  for (const d of weekDates(date)) {
    const active = activeOn(habit, d);
    if (!active) continue;
    const { schedule } = active;
    const complete = isComplete(habit, d, entries.get(d));
    if (schedule.kind === 'weekly') {
      const part = weekly.get(schedule.times) ?? { days: 0, done: 0 };
      part.days += 1;
      part.done += complete ? 1 : 0;
      weekly.set(schedule.times, part);
    } else if (schedule.kind === 'daily' || schedule.days.includes(weekdayOf(d))) {
      planned += 1;
      done += complete ? 1 : 0;
    }
  }
  // One "times a week" goal all week: show that goal in full, even if the habit
  // only began on Wednesday, so this always agrees with the Today screen.
  if (weekly.size === 1 && planned === 0) {
    const [[times, part]] = weekly;
    return { done: Math.min(times, part.done), planned: times };
  }
  // The schedule changed mid-week, so each part is scaled to the days it covers.
  for (const [times, part] of weekly) {
    const needed = Math.floor((times * part.days) / 7);
    planned += needed;
    done += Math.min(needed, part.done);
  }
  return { done, planned };
}

/**
 * Best and worst day of the week: { best: [0..6], worst: [0..6] }, or null
 * when there isn't enough to go on. A weekday needs to have come up at least
 * twice before it counts, so one lucky Monday isn't called a pattern.
 *
 * For "X times per week" habits every day is an equal chance, so this shows
 * which days sessions usually land on.
 */
export function bestAndWorstDays(habit, entries, today) {
  const stats = Array.from({ length: 7 }, () => ({ done: 0, total: 0 }));
  for (let d = startDate(habit); d <= today; d = addDays(d, 1)) {
    const active = activeOn(habit, d);
    if (!active) continue;
    const { schedule } = active;
    if (schedule.kind === 'weekdays' && !schedule.days.includes(weekdayOf(d))) continue;
    const complete = isComplete(habit, d, entries.get(d));
    if (d === today && !complete) continue;
    const day = stats[weekdayOf(d)];
    day.total += 1;
    day.done += complete ? 1 : 0;
  }
  const rated = stats.map((s, day) => ({ day, total: s.total, rate: s.done / s.total })).filter((s) => s.total >= 2);
  if (rated.length < 2) return null;
  const top = Math.max(...rated.map((r) => r.rate));
  const bottom = Math.min(...rated.map((r) => r.rate));
  if (top === bottom) return { best: [], worst: [] };
  return {
    best: rated.filter((r) => r.rate === top).map((r) => r.day),
    worst: rated.filter((r) => r.rate === bottom).map((r) => r.day),
  };
}

// ---------------------------------------------------------------- session types

/** How often each session type was logged between two dates, inclusive. */
export function variantCounts(habit, entries, from, to) {
  const counts = Object.fromEntries(habit.variants.map((v) => [v, 0]));
  for (const entry of entries.values()) {
    if (entry.date >= from && entry.date <= to && entry.variant in counts) counts[entry.variant] += 1;
  }
  return counts;
}

/**
 * Which session type to suggest: the one done least so far this week. On a
 * tie, the one that has gone longest without being done, so Upper and Lower
 * take turns. Anything logged on `date` itself is ignored.
 */
export function nextVariant(habit, entries, date) {
  const counts = variantCounts(habit, entries, startOfWeek(date), addDays(date, -1));
  const lastDone = (variant) => [...entries.values()]
    .filter((e) => e.variant === variant && e.date < date)
    .reduce((latest, e) => (e.date > latest ? e.date : latest), '');
  return [...habit.variants].sort((a, b) => counts[a] - counts[b]
    || (lastDone(a) < lastDone(b) ? -1 : lastDone(a) > lastDone(b) ? 1 : 0))[0];
}
