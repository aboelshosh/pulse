// Add a schedule change from the habit's own screen.
import { h } from '../components/dom.js';
import { changeDates, changeProblem, field, group, readNumber, schedulePicker } from '../components/form.js';
import { openSheet } from '../components/sheet.js';
import { showToast } from '../components/toast.js';
import * as state from '../state.js';
import { formatDMY } from '../utils/dates.js';
import { activeOn } from '../utils/schedule.js';

export function openScheduleChange(habit) {
  const today = state.getToday();
  const active = activeOn(habit, today) ?? habit.scheduleHistory.at(-1);
  const picker = schedulePicker(active.schedule);
  const dates = changeDates(today);
  const target = h('input', {
    class: 'field num', id: 'c-target', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: String(active.target),
  });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });

  openSheet({
    title: 'Change schedule',
    colour: habit.colour,
    content: (close) => h('div', { class: 'stack' },
      error,
      group('New schedule', picker.el),
      habit.type !== 'check' && field(`Daily target (${habit.unit})`, target),
      dates.el,
      h('button', {
        class: 'btn btn-primary', type: 'button', onclick: () => {
          const change = {
            schedule: picker.read(), target: habit.type === 'check' ? 1 : readNumber(target), ...dates.read(),
          };
          const problem = changeProblem(change, today);
          if (problem) { error.textContent = problem; error.hidden = false; return; }
          state.updateHabit(habit.id, {}, change);
          close();
          showToast(`New schedule starts ${change.effectiveFrom === today ? 'today' : formatDMY(change.effectiveFrom)}`);
        },
      }, 'Add change')),
  });
}
