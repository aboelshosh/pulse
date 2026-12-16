// Automatic checks for the date and schedule rules. Open test.html to run them.
import * as D from './dates.js';
import * as S from './schedule.js';
import * as X from './export-notes.js';
import { migrate } from '../db.js';
import * as B from './backup.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}
function equal(actual, expected, label = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label} expected ${e}, got ${a}`.trim());
}

const DAILY = { kind: 'daily' };
const WED_FRI = { kind: 'weekdays', days: [2, 4] };
const weekly = (times) => ({ kind: 'weekly', times });
const habit = (history, extra = {}) => ({
  id: 'h', type: 'check', archived: false,
  scheduleHistory: history.map(([schedule, effectiveFrom, effectiveTo, target = 1]) => (
    { schedule, effectiveFrom, target, ...(effectiveTo ? { effectiveTo } : {}) })),
  ...extra,
});
const log = (...dates) => new Map(dates.map((d) => [d, { date: d, value: 1 }]));

// Reference calendar: 2026-06-01 is a Monday.

export function runTests() {
  results.length = 0;

  test('Weeks start on Monday', () => {
    equal(D.weekdayOf('2026-06-01'), 0);
    equal(D.startOfWeek('2026-06-07'), '2026-06-01');
  });
  test('Dates display as DD/MM/YYYY', () => equal(D.formatDMY('2026-12-05'), '05/12/2026'));
  test('Adding days survives month ends, leap years and daylight saving', () => {
    equal(D.addDays('2028-02-28', 1), '2028-02-29');
    equal(D.addDays('2026-12-31', 1), '2027-01-01');
    equal(D.addDays('2026-10-03', 1), '2026-10-04');
    equal(D.addDays('2026-10-04', 1), '2026-10-05');
    equal(D.diffDays('2026-10-01', '2026-10-31'), 30);
  });
  test('Today follows Sydney, not UTC', () => {
    equal(D.todayISO('Australia/Sydney', new Date('2026-06-01T13:59:00Z')), '2026-06-01');
    equal(D.todayISO('Australia/Sydney', new Date('2026-06-01T14:00:00Z')), '2026-06-02');
  });

  test('Wed/Fri habit is due only on Wednesday and Friday', () => {
    const h = habit([[WED_FRI, '2026-06-01']]);
    equal(D.weekDates('2026-06-01').map((d) => S.dayStatus(h, d, log()).due),
      [false, false, true, false, true, false, false]);
  });
  test('A habit is not due before it starts, or when archived', () => {
    const h = habit([[DAILY, '2026-06-03']]);
    equal(S.dayStatus(h, '2026-06-02', log()).due, false);
    equal(S.dayStatus({ ...h, archived: true }, '2026-06-04', log()).due, false);
  });
  test('Skipping Tuesday does not break a Wed/Fri streak', () => {
    const h = habit([[WED_FRI, '2026-06-01']]);
    const e = log('2026-06-03', '2026-06-05', '2026-06-10');
    equal(S.streaks(h, e, '2026-06-11'), { current: 3, best: 3, unit: 'day' });
  });
  test('Missing a scheduled day does break it', () => {
    const h = habit([[WED_FRI, '2026-06-01']]);
    const e = log('2026-06-03', '2026-06-05', '2026-06-12');
    equal(S.streaks(h, e, '2026-06-13'), { current: 1, best: 2, unit: 'day' });
  });
  test('An unfinished today keeps the streak alive', () => {
    const h = habit([[DAILY, '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-02');
    equal(S.streaks(h, e, '2026-06-03').current, 2);
    equal(S.streaks(h, e, '2026-06-04').current, 0);
  });

  test('4 times per week: streak counts weeks that hit the target', () => {
    const h = habit([[weekly(4), '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04',
      '2026-06-08', '2026-06-10', '2026-06-12', '2026-06-14', '2026-06-15');
    equal(S.streaks(h, e, '2026-06-16'), { current: 2, best: 2, unit: 'week' });
  });
  test('4 times per week: a week with 3 breaks the streak', () => {
    const h = habit([[weekly(4), '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04',
      '2026-06-08', '2026-06-10', '2026-06-12');
    equal(S.streaks(h, e, '2026-06-14').current, 1, 'Sunday, still open:');
    equal(S.streaks(h, e, '2026-06-15').current, 0, 'next Monday:');
  });
  test('Times per week: stays listed on the day it is met, then is done for the week', () => {
    const h = habit([[weekly(2), '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-03');
    equal(S.dayStatus(h, '2026-06-03', e), { due: true, weekDone: false, week: { done: 2, times: 2 } });
    equal(S.dayStatus(h, '2026-06-04', e).weekDone, true);
    equal(S.dayStatus(h, '2026-06-08', e).due, true, 'new week:');
  });
  test('Times per week: a part first week is scaled down', () => {
    const h = habit([[weekly(4), '2026-06-04']]); // Thursday: 4 days left, needs 2
    equal(S.streaks(h, log('2026-06-04', '2026-06-06'), '2026-06-08').current, 1);
    const sunday = habit([[weekly(4), '2026-06-07']]); // 1 day left, ignored
    equal(S.buildPeriods(sunday, log(), '2026-06-08')[0].state, 'ignored');
  });

  // Wed/Fri, then daily for 10 to 16 June, then back to Wed/Fri by itself.
  const seasonal = () => habit([[WED_FRI, '2026-06-01'], [DAILY, '2026-06-10', '2026-06-16']]);
  test('Wed/Fri to daily and back: the right schedule applies on each date', () => {
    const h = seasonal();
    const due = [];
    for (let d = '2026-06-08'; d <= '2026-06-19'; d = D.addDays(d, 1)) {
      if (S.dayStatus(h, d, log()).due) due.push(Number(d.slice(8)));
    }
    equal(due, [10, 11, 12, 13, 14, 15, 16, 17, 19]);
  });
  test('Wed/Fri to daily and back: the streak runs through both changes', () => {
    const e = log('2026-06-03', '2026-06-05', '2026-06-10', '2026-06-11', '2026-06-12',
      '2026-06-13', '2026-06-14', '2026-06-15', '2026-06-16', '2026-06-17', '2026-06-19');
    equal(S.streaks(seasonal(), e, '2026-06-20'), { current: 11, best: 11, unit: 'day' });
    e.delete('2026-06-13'); // a Saturday, only due because of the daily period
    equal(S.streaks(seasonal(), e, '2026-06-20'), { current: 5, best: 5, unit: 'day' });
  });
  test('Wed/Fri to daily and back: completion rate uses each date’s schedule', () => {
    const e = log('2026-06-10', '2026-06-11', '2026-06-12', '2026-06-17');
    const r = S.completionRate(seasonal(), e, '2026-06-18', 9); // due 10 to 17 June
    equal([r.done, r.expected], [4, 8]);
  });

  test('Editing a schedule adds to history and leaves the past alone', () => {
    const h = habit([[WED_FRI, '2026-06-01']]);
    const next = S.addScheduleChange(h.scheduleHistory,
      { schedule: DAILY, target: 1, effectiveFrom: '2026-06-10' }, '2026-06-10');
    equal(next.length, 2);
    equal(next[0], h.scheduleHistory[0]);
    equal(S.dayStatus({ ...h, scheduleHistory: next }, '2026-06-09', log()).due, false);
  });
  test('Two edits on the same day keep only the latest', () => {
    let hist = habit([[WED_FRI, '2026-06-01']]).scheduleHistory;
    hist = S.addScheduleChange(hist, { schedule: DAILY, target: 1, effectiveFrom: '2026-06-10' }, '2026-06-10');
    hist = S.addScheduleChange(hist, { schedule: weekly(3), target: 1, effectiveFrom: '2026-06-10' }, '2026-06-10');
    equal(hist.map((x) => x.schedule.kind), ['weekdays', 'weekly']);
  });
  test('A schedule change cannot start in the past', () => {
    let message = '';
    try { S.addScheduleChange([], { schedule: DAILY, effectiveFrom: '2026-06-01' }, '2026-06-02'); }
    catch (err) { message = err.message; }
    equal(message, 'Schedule changes can start today or later.');
  });
  test('Changing a target does not change past results', () => {
    const h = habit([[DAILY, '2026-06-01', null, 60], [DAILY, '2026-06-03', null, 30]], { type: 'duration' });
    const entry = { value: 40 };
    equal(S.isComplete(h, '2026-06-02', entry), false);
    equal(S.isComplete(h, '2026-06-03', entry), true);
  });

  test('Completion rate ignores an unfinished today', () => {
    const h = habit([[DAILY, '2026-06-01']]);
    equal(S.completionRate(h, log('2026-06-01', '2026-06-02'), '2026-06-03', 7).rate, 1);
  });
  test('Completion rate is empty when nothing was scheduled', () => {
    equal(S.completionRate(habit([[DAILY, '2026-06-03']]), log(), '2026-06-03', 7).rate, null);
  });
  test('Completion rate for times per week: extra sessions cannot hide a missed week', () => {
    const h = habit([[weekly(2), '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04');
    const r = S.completionRate(h, e, '2026-06-15', 15);
    equal([r.done, r.expected], [2, 4]);
  });
  test('Completion rate for times per week: a part week in the window is judged on the whole week', () => {
    const h = habit([[weekly(4), '2026-06-01']]);
    const e = log('2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04');
    equal(S.completionRate(h, e, '2026-06-08', 4).rate, 1);
  });

  // ---- calendar, overview and export

  test('Calendar months start on a Monday column', () => {
    const cells = D.monthCells('2026-12-16'); // 1 December 2026 is a Tuesday
    equal([cells[0], cells[1], cells.length], [null, '2026-12-01', 32]);
    equal(D.addMonths('2026-01-31', -1), '2025-12-01');
    equal(D.addMonths('2026-12-05', 1), '2027-01-01');
    equal(D.formatMonth('2026-12-16'), 'December 2026');
  });
  test('Calendar colours each day by the schedule in force that day', () => {
    const h = seasonal();
    const state = (d, e) => S.calendarState(h, d, e, '2026-06-18');
    equal(state('2026-05-31'), 'before');
    equal(state('2026-06-04'), 'off', 'Thursday, Wed/Fri:');
    equal(state('2026-06-05'), 'missed', 'Friday, Wed/Fri:');
    equal(state('2026-06-11'), 'missed', 'Thursday, daily:');
    equal(state('2026-06-18'), 'off', 'Thursday, reverted:');
    equal(state('2026-06-04', { value: 1 }), 'done', 'extra day:');
    equal(state('2026-06-19'), 'future');
  });
  test('Calendar: part progress, today, and times per week', () => {
    const h = habit([[DAILY, '2026-06-01', null, 60]], { type: 'duration' });
    equal(S.calendarState(h, '2026-06-01', { value: 20 }, '2026-06-03'), 'partial');
    equal(S.calendarState(h, '2026-06-03', undefined, '2026-06-03'), 'open');
    equal(S.calendarState(habit([[weekly(3), '2026-06-01']]), '2026-06-02', undefined, '2026-06-03'), 'off');
  });
  test('Weekly ring: plans the whole week and ignores extra sessions', () => {
    equal(S.weekTotals(habit([[WED_FRI, '2026-06-01']]), log('2026-06-02', '2026-06-03'), '2026-06-04'),
      { done: 1, planned: 2 });
    equal(S.weekTotals(habit([[weekly(2), '2026-06-01']]), log('2026-06-01', '2026-06-02', '2026-06-03'), '2026-06-04'),
      { done: 2, planned: 2 });
  });
  test('Weekly ring: 4 times a week shows 4, even when the habit began mid-week', () => {
    for (const start of ['2026-06-01', '2026-06-03', '2026-06-07']) {
      equal(S.weekTotals(habit([[weekly(4), start]]), log(start), '2026-06-07'), { done: 1, planned: 4 }, start);
    }
    const changed = habit([[WED_FRI, '2026-06-01'], [weekly(4), '2026-06-04']]); // Wed, then 4 days at 4x
    equal(S.weekTotals(changed, log(), '2026-06-04'), { done: 0, planned: 3 }, 'changed mid-week:');
  });
  test('Best and worst day of the week', () => {
    const h = habit([[WED_FRI, '2026-06-01']]);
    const e = log('2026-06-03', '2026-06-10', '2026-06-12');
    equal(S.bestAndWorstDays(h, e, '2026-06-13'), { best: [2], worst: [4] });
    equal(S.bestAndWorstDays(h, e, '2026-06-10'), null, 'too little history:');
    e.set('2026-06-05', { value: 1 });
    equal(S.bestAndWorstDays(h, e, '2026-06-13'), { best: [], worst: [] }, 'all equal:');
  });
  test('Notes export: date range, commas, quotes and line breaks', () => {
    const entries = new Map([
      ['2026-06-03', { date: '2026-06-03', value: 1, note: 'Said "good", then left\nEarly' }],
      ['2026-06-02', { date: '2026-06-02', value: 1 }],
      ['2026-05-01', { date: '2026-05-01', value: 1, note: 'Too old' }],
    ]);
    const list = X.entriesBetween(entries, '2026-06-01', '2026-06-30');
    const h = { name: 'Log', type: 'check', unit: '' };
    equal(X.notesCsv(h, list),
      '\uFEFF"Date","Value","Note"\r\n"02/06/2026","1",""\r\n"03/06/2026","1","Said ""good"", then left\nEarly"\r\n');
    equal(X.notesText(h, list, '2026-06-01', '2026-06-30'),
      'Log\n01/06/2026 to 30/06/2026\n1 note\n\n03/06/2026 (Done)\nSaid "good", then left\nEarly\n');
    equal(X.fileSlug('Site learning log!'), 'site-learning-log');
  });

  // ---- session types (Upper / Lower)

  const training = habit([[weekly(4), '2026-06-01']], { variants: ['Upper', 'Lower'] });
  const sessions = (list) => new Map(list.map(([date, variant]) => [date, { date, value: 1, ...(variant ? { variant } : {}) }]));
  test('Upper and Lower take turns, and the week evens out', () => {
    const next = (list, date) => S.nextVariant(training, sessions(list), date);
    equal(next([], '2026-06-01'), 'Upper', 'first ever:');
    equal(next([['2026-06-01', 'Upper']], '2026-06-02'), 'Lower');
    equal(next([['2026-06-01', 'Upper'], ['2026-06-02', 'Lower']], '2026-06-04'), 'Upper');
    equal(next([['2026-06-01', 'Upper'], ['2026-06-02', 'Upper'], ['2026-06-03', 'Lower']], '2026-06-04'), 'Lower');
    equal(next([['2026-06-06', 'Lower'], ['2026-06-07', 'Upper']], '2026-06-08'), 'Lower', 'new week:');
    equal(next([['2026-06-02', 'Upper']], '2026-06-02'), 'Upper', 'ignores the day itself:');
  });
  test('Upper and Lower both count towards 4 a week, as do older unlabelled days', () => {
    const e = sessions([['2026-06-01', 'Upper'], ['2026-06-02', 'Lower'], ['2026-06-04', 'Upper'], ['2026-06-05']]);
    equal(S.weekTotals(training, e, '2026-06-06'), { done: 4, planned: 4 });
    equal(S.streaks(training, e, '2026-06-08').current, 1);
    equal(S.variantCounts(training, e, '2026-06-01', '2026-06-07'), { Upper: 2, Lower: 1 });
  });
  test('Upgrading adds Upper and Lower to Training only, and keeps every entry', () => {
    const entries = [{ id: 'a:2026-06-01', habitId: 'a', date: '2026-06-01', value: 1, note: 'Squats' }];
    const out = migrate({
      habits: [{ id: 'a', name: 'Training', type: 'check' }, { id: 'b', name: 'Prayer', type: 'check' }],
      entries, settings: { schemaVersion: 1 },
    });
    equal(out.habits.map((x) => x.variants ?? null), [['Upper', 'Lower'], null]);
    equal(out.entries, entries);
    equal(out.settings.schemaVersion, 2);
  });
  test('Notes export includes the session type', () => {
    const list = [{ date: '2026-06-01', value: 1, variant: 'Upper', note: 'Bench' }, { date: '2026-06-02', value: 1 }];
    const h = { name: 'Training', type: 'check', unit: '' };
    equal(X.notesCsv(h, list), '\uFEFF"Date","Value","Session","Note"\r\n"01/06/2026","1","Upper","Bench"\r\n"02/06/2026","1","",""\r\n');
    equal(X.notesText(h, list, '2026-06-01', '2026-06-02').includes('01/06/2026 (Upper)'), true);
  });

  // ---- backup and restore

  const full = () => ({
    settings: { id: 'app', accent: 'lime', motion: 'reduce', timezone: 'Australia/Perth', lastExportDate: '2026-06-01',
      reminderHiddenUntil: null, setupDone: true, schemaVersion: 2 },
    habits: [{ id: 'a', name: 'Training', label: '', icon: '🏋️', colour: 'coral', pattern: 'hex', type: 'check', unit: '',
      promptForNote: true, variants: ['Upper', 'Lower'],
      scheduleHistory: [{ schedule: weekly(4), target: 1, effectiveFrom: '2026-06-01' },
        { schedule: WED_FRI, target: 1, effectiveFrom: '2026-06-10', effectiveTo: '2026-06-20' }],
      createdAt: 5, archived: false, sortOrder: 0 }],
    entries: [{ id: 'a:2026-06-01', habitId: 'a', date: '2026-06-01', value: 1, timestamp: 9, note: 'PB, "easy"\nnext: 80kg', variant: 'Upper' }],
  });
  const refused = (change) => {
    const raw = JSON.parse(B.backupText(full(), '2026-06-30'));
    change(raw);
    try { B.readBackup(JSON.stringify(raw)); return false; } catch (err) { return err.message; }
  };
  test('A backup restores exactly what was saved', () => {
    const out = B.readBackup(B.backupText(full(), '2026-06-30'));
    equal(out.habits, full().habits);
    equal(out.entries, full().entries);
    equal([out.settings.accent, out.settings.motion, out.settings.timezone, out.settings.lastExportDate],
      ['lime', 'reduce', 'Australia/Perth', '2026-06-30']);
  });
  test('Files that are not backups are refused', () => {
    for (const bad of ['', 'hello', '{}', '[]', 'null', '{"format":"other"}']) {
      let message = '';
      try { B.readBackup(bad); } catch (err) { message = err.message; }
      equal(message.startsWith('That isn’t a Pulse backup'), true, bad);
    }
  });
  test('Damaged backups are refused', () => {
    const broken = [
      (r) => { delete r.entries; }, (r) => { r.habits[0].name = ''; }, (r) => { r.habits[0].type = 'x'; },
      (r) => { r.habits[0].scheduleHistory = []; }, (r) => { r.habits[0].scheduleHistory[0].target = 0; },
      (r) => { r.habits[0].scheduleHistory[0].schedule = { kind: 'weekly', times: 9 }; },
      (r) => { r.habits[0].scheduleHistory[0].effectiveFrom = '2026-02-31'; },
      (r) => { r.entries[0].date = '01/06/2026'; }, (r) => { r.entries[0].value = '1'; },
      (r) => { r.entries[0].habitId = 'gone'; }, (r) => { r.entries.push(r.entries[0]); },
      (r) => { r.habits.push(r.habits[0]); }, (r) => { delete r.settings.schemaVersion; },
    ];
    broken.forEach((change, i) => equal(String(refused(change)).includes('damaged'), true, `case ${i}:`));
    equal(refused((r) => { r.settings.schemaVersion = 99; }), 'This data was made by a newer version of Pulse.');
  });
  test('An older backup is upgraded, and unknown looks fall back safely', () => {
    const raw = JSON.parse(B.backupText(full(), '2026-06-30'));
    raw.settings.schemaVersion = 1;
    raw.settings.timezone = 'Mars/Olympus';
    delete raw.habits[0].variants;
    raw.habits[0].colour = 'red;background:url(x)';
    const out = B.readBackup(JSON.stringify(raw));
    equal([out.habits[0].variants, out.habits[0].colour, out.settings.timezone, out.settings.schemaVersion],
      [['Upper', 'Lower'], 'cyan', 'Australia/Sydney', 2]);
  });
  test('The backup reminder appears after 30 days, and Later hides it', () => {
    const s = { timezone: 'Australia/Sydney', lastExportDate: '2026-06-01', reminderHiddenUntil: null };
    const list = [{ createdAt: Date.parse('2026-05-01T02:00:00Z') }];
    equal(B.backupDue(s, list, '2026-06-30'), false, '29 days:');
    equal(B.backupDue(s, list, '2026-07-01'), true, '30 days:');
    equal(B.backupDue({ ...s, reminderHiddenUntil: '2026-07-08' }, list, '2026-07-07'), false, 'hidden:');
    equal(B.backupDue({ ...s, reminderHiddenUntil: '2026-07-08' }, list, '2026-07-08'), true, 'back again:');
    equal(B.backupDue({ ...s, lastExportDate: null }, list, '2026-05-31'), true, 'never backed up:');
    equal(B.backupDue({ ...s, lastExportDate: null }, [], '2026-07-01'), false, 'no habits:');
  });

  return results;
}
