// Builds the text of the notes export. Sharing it is done in ui/export-sheet.js.
import { formatDMY } from './dates.js';

/** Entries within the dates given (inclusive), oldest first. */
export const entriesBetween = (entries, from, to) => [...entries.values()]
  .filter((e) => e.date >= from && e.date <= to)
  .sort((a, b) => (a.date < b.date ? -1 : 1));

const amount = (habit, e) => (habit.type === 'check' ? e.variant ?? 'Done' : `${e.value} ${habit.unit}`);

/** Readable text: only the days that have a note. */
export function notesText(habit, list, from, to) {
  const notes = list.filter((e) => e.note);
  return [
    habit.name,
    `${formatDMY(from)} to ${formatDMY(to)}`,
    `${notes.length} note${notes.length === 1 ? '' : 's'}`,
    ...notes.map((e) => `\n${formatDMY(e.date)} (${amount(habit, e)})\n${e.note}`),
  ].join('\n') + '\n';
}

/** Spreadsheet rows: every logged day, with or without a note. */
export function notesCsv(habit, list) {
  // Quotes inside a note are doubled, which is how CSV keeps commas and line
  // breaks in one cell. The leading mark tells Excel the file is UTF-8.
  const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  // Habits with session types (Upper, Lower) get one more column.
  const typed = list.some((e) => e.variant);
  const rows = [['Date', habit.type === 'check' ? 'Value' : `Value (${habit.unit})`, ...(typed ? ['Session'] : []), 'Note'],
    ...list.map((e) => [formatDMY(e.date), e.value, ...(typed ? [e.variant ?? ''] : []), e.note ?? ''])];
  return `﻿${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

export const fileSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'habit';
