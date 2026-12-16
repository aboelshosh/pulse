// Date helpers. A "day" is always a plain YYYY-MM-DD string.
//
// The only place a real clock is read is todayISO(), which asks "what date is
// it in the chosen timezone right now?". Everything else is calendar maths on
// the string, done in UTC so daylight saving can never skip or repeat a day.

const DAY_MS = 86400000;

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function todayISO(timeZone = 'Australia/Sydney', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const toMs = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export const addDays = (iso, n) => new Date(toMs(iso) + n * DAY_MS).toISOString().slice(0, 10);

/** Whole days from a to b (positive when b is later). */
export const diffDays = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY_MS);

/** 0 = Monday ... 6 = Sunday. */
export const weekdayOf = (iso) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;

/** The Monday of the week containing this date. */
export const startOfWeek = (iso) => addDays(iso, -weekdayOf(iso));

/** The seven dates, Monday to Sunday, of the week containing this date. */
export function weekDates(iso) {
  const monday = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** 2026-12-15 -> 15/12/2026 */
export const formatDMY = (iso) => iso.split('-').reverse().join('/');

// ---------------------------------------------------------------- months

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** The first of the month containing this date. */
export const startOfMonth = (iso) => `${iso.slice(0, 8)}01`;

/** The first of the month n months away from this date's month. */
export function addMonths(iso, n) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

/** Every date in the month, with nulls in front so column one is a Monday. */
export function monthCells(iso) {
  const first = startOfMonth(iso);
  const cells = Array(weekdayOf(first)).fill(null);
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) cells.push(d);
  return cells;
}

/** 2026-12-15 -> December 2026 */
export const formatMonth = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
