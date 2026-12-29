/** The activity form: done once or repeating, a checklist, and when a routine repeats. */
import { db } from '../../core/state';
import { descendants, relsTo } from '../../core/relations';
import { t, tp, type PluralKey, type TextKey } from '../../i18n/index';
import { eg, egItem, example, hintEg } from '../examples';
import { nthWord, statusLabels, streakText, weekdayName } from '../text';
import { ACTIVITY_STATUS } from '../../core/model';
import {
  isRoutine,
  lastOccurrence,
  monthDay,
  monthRule,
  nthInMonth,
  routineStart,
  sched,
  weekday,
  type Routine,
  type Sched,
} from '../../core/routines/schedule';
import { dateInput, parseDateInput, today } from '../../core/dates';
import { $, esc, linkTag } from '../dom';
import { checklist, linkSection } from './picker';
import { doneLast } from '../../core/util';
import { doneDay } from '../../core/done-log';
import { consistency, routineStreak } from '../../core/routines/keeping';
import {
  area,
  date,
  field,
  finishedField,
  linksOf,
  modal,
  num,
  select,
  text,
  type Errors,
  type FormVals,
  type New,
} from './form';
import type { Activity, ISODate, ListItem, Period, RelType, Repeat } from '../../core/model';

export function activityForm(a: New<Activity>) {
  const pick = (type: RelType) => linksOf(a, type);
  const others = db.activities.filter(x => x.id !== a.id);
  // An activity cannot be placed under itself or one of its own sub-activities.
  const below = a.id ? descendants(a.id, 'subactivity') : [];
  const parents: Record<string, string> = { '': t('f.none') };
  others.filter(x => !below.includes(x.id)).forEach(x => (parents[x.id] = x.title));
  const children = a.id ? relsTo(a.id, 'subactivity').map(r => r.from) : [];
  // A list's status follows its items; a list that repeats is a list routine.
  const list = a.id
    ? Array.isArray(a.list) && a.list
    : ['list', 'listRoutine'].includes(a.links?.repeat as string) && [];
  return `
    ${field('title', t('f.activity'), text('title', a.title, eg(list ? 'list' : 'activity')))}
    ${field('description', t('f.details'), area('description', a.description, hintEg('f.detailsPh', 'details')))}
    ${field('reward', t('f.reward'), text('reward', a.reward, example('reward'), 120), esc(t('f.rewardHint')))}
    ${list ? listEditor(list) : `<div class="field"><button type="button" class="btn ghost" data-to-list>${t('list.make')}</button></div>`}
    <div class="${list ? 'row2' : 'row3'}">
      ${list ? '' : field('status', t('f.status'), select('status', statusLabels(ACTIVITY_STATUS, 'activity.'), a.status || 'todo'))}
      ${field('startDate', t('f.startDate'), date('startDate', isRoutine(a) ? routineStart(a) : a.id ? a.startDate : a.startDate || today()))}
      ${field('dueDate', t('f.dueDate'), date('dueDate', a.dueDate))}
    </div>
    ${!list || a.status === 'done' ? finishedField('doneAt', a.status === 'done' && !isRoutine(a), a.id ? doneDay(a as Activity) : undefined) : ''}
    ${repeatFields(a)}
    ${linkSection(
      `${field('parent', t('f.parentActivity'), select('parent', parents, pick('subactivity')[0] || ''), t('f.parentActivityHint'))}
    ${children.length ? `<div class="field"><span class="label">${t('f.subActivities')}</span><div class="links">${children.map(linkTag).join('')}</div></div>` : ''}
    ${checklist('goals', t('f.contributes'), 'goal', db.goals, pick('contributes'))}
    ${checklist('states', t('f.improves'), 'state', db.states, pick('improves'))}
    ${checklist(
      'depends',
      t('f.depends'),
      'activity',
      others.filter(x => !isRoutine(x)),
      pick('depends'),
    )}`,
      !!a.id,
    )}`;
}

// A list's items in its form: tick, rename or remove each; Enter in one adds the next below it.
// `pos` is the item's place in the list, so an unticked row can go back to it.
export const listRow = (
  i: Partial<ListItem> = { id: '', text: '', done: false },
  pos: number | string = '',
) => `<div class="li-row" data-li-row="${i.id}" data-pos="${pos}">
  <input type="checkbox" class="li-check" ${i.done ? 'checked' : ''} aria-label="${esc(t('list.tick'))}">
  <input type="text" class="li-input" enterkeyhint="enter" value="${esc(i.text)}" placeholder="${esc(egItem())}" aria-label="${esc(t('list.item'))}">
  <button type="button" class="icon-btn li-del" data-li-del aria-label="${esc(t('list.remove'))}" title="${esc(t('list.remove'))}">×</button></div>`;
// Ticked rows are hidden (CSS) until the toggle shows them.
export function listEditor(list: ListItem[]) {
  const n = list.filter(i => i.done).length;
  return `<div class="field" data-field="list"><span class="label">${t('list.items')}</span>
    <div class="li-rows hide-done" id="listRows">${(list.length ? doneLast(list) : [undefined]).map(i => listRow(i, list.indexOf(i!))).join('')}</div>
    <div class="li-foot"><button type="button" class="btn ghost li-add" data-li-add><span aria-hidden="true">+</span> ${t('list.add')}</button>
    <button type="button" class="chip li-show-done" data-li-done-toggle aria-pressed="false" ${n ? '' : 'hidden'}>${esc(t('list.showDone', { n }))}</button></div>
    <div class="err"></div><div class="hint">${t('list.hint')}</div></div>`;
}
// The toggle's count and wording; none while nothing is ticked or the items are ticked per day.
export function updateListDone() {
  const rows = $('#listRows'),
    b = modal.querySelector<HTMLElement>('[data-li-done-toggle]');
  if (!rows || !b) return;
  const n = rows.querySelectorAll('.li-check:checked').length,
    hide = rows.classList.contains('hide-done');
  b.hidden = !n || rows.classList.contains('no-ticks');
  b.textContent = hide ? t('list.showDone', { n }) : t('list.hideDone');
  b.setAttribute('aria-pressed', String(!hide));
}
// An activity or routine made into a list (or list routine): items take the place of its status.
export function makeList(btn: HTMLElement) {
  btn.parentElement!.outerHTML = listEditor([]);
  $('#listRows').dataset.made = '1'; // left empty, it is saved as no list after all
  const status = modal.querySelector('[data-field="status"]');
  status?.parentElement!.classList.replace('row3', 'row2');
  status?.remove();
  updateRepeatFields();
  $<HTMLElement>('#listRows .li-input').focus();
}
// New rows go above the ticked ones; `focus` puts the cursor in the new row.
export function addListRow(after: Element | null = null, focus = true) {
  const rows = $('#listRows'),
    firstDone = [...rows.children].find(r => r.querySelector<HTMLInputElement>('.li-check')!.checked);
  if (after) after.insertAdjacentHTML('afterend', listRow());
  else if (firstDone) firstDone.insertAdjacentHTML('beforebegin', listRow());
  else rows.insertAdjacentHTML('beforeend', listRow());
  const row = (
    after ? after.nextElementSibling : firstDone ? firstDone.previousElementSibling : rows.lastElementChild
  )!;
  if (focus) row.querySelector<HTMLElement>('.li-input')!.focus();
}
// Ticking an item in the form moves it below the ones still to do; unticking moves it back above them.
export function placeListRow(row: HTMLElement) {
  const rows = $('#listRows'),
    done = row.querySelector<HTMLInputElement>('.li-check')!.checked;
  row.remove();
  const firstDone = [...rows.children].find(r => r.querySelector<HTMLInputElement>('.li-check')!.checked);
  // Back above the first row still to do that came after it in the list, or else above the ticked ones.
  const pos = Number(row.dataset.pos),
    later =
      !done &&
      row.dataset.pos !== '' &&
      [...(rows.children as HTMLCollectionOf<HTMLElement>)].find(
        r =>
          !r.querySelector<HTMLInputElement>('.li-check')!.checked &&
          r.dataset.pos !== '' &&
          Number(r.dataset.pos) > pos,
      );
  if (later) later.before(row);
  else if (done || !firstDone) rows.append(row);
  else firstDone.before(row);
  updateListDone();
  // The form stays where it was; a row hidden once ticked leaves the keyboard on the toggle.
  const check = row.querySelector<HTMLElement>('.li-check')!;
  (check.offsetParent ? check : modal.querySelector<HTMLElement>('[data-li-done-toggle]')!).focus({
    preventScroll: true,
  });
}

// The first step of a new activity: one done once, a list to tick off, a routine, or a list ticked off each time.
// Each kind has an icon: a tick, ticked lines, arrows going round, or ticked lines going round.
export const ACT_KIND_ICONS: Record<string, string> = {
  once: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.4l2.6 2.6 5-5.4"/>',
  list: '<path d="M3.5 6.5l1.5 1.5 2.5-3M3.5 12.5l1.5 1.5 2.5-3M3.5 18.5l1.5 1.5 2.5-3M11 6.5h9.5M11 12.5h9.5M11 18.5h9.5"/>',
  routine: '<path d="M19.5 9.5A8 8 0 0 0 5 7.5M4.5 14.5A8 8 0 0 0 19 16.5"/><path d="M5 3.5v4h4M19 20.5v-4h-4"/>',
  listRoutine:
    '<path d="M3 5.5l1.5 1.5 2.5-3M3 11.5l1.5 1.5 2.5-3M10 5.5h10M10 11.5h4M3 17.5h7"/><path d="M21.5 17.5a4 4 0 1 1-1.4-3.1"/><path d="M20.6 11.6v2.9h-2.9"/>',
};
export const activityChoice = () =>
  `<div class="act-choice" role="group" aria-label="${esc(t('f.actKind'))}">${['once', 'list', 'routine', 'listRoutine']
    .map(
      k =>
        `<button type="button" class="act-choice-btn kind-${k}" data-act-kind="${k}"><svg class="act-choice-icon" viewBox="0 0 24 24" aria-hidden="true">${ACT_KIND_ICONS[k]}</svg><strong>${esc(t(('f.actKind.' + k) as TextKey))}</strong><span>${esc(t(('f.actKind.' + k + 'Hint') as TextKey))}</span></button>`,
    )
    .join('')}</div>`;

// Whether and how an activity repeats; a repeating activity is a routine. The common kinds – a number
// of times a week or month, or specific weekdays – or a custom recurrence, and when it ends.
// Each common kind is a unit and what it falls on, as in the custom recurrence.
export const REPEAT_PRESETS: Record<string, { unit: Period; on: string }> = {
  week: { unit: 'week', on: 'times' },
  month: { unit: 'month', on: 'times' },
  days: { unit: 'week', on: 'days' },
};

export function repeatPreset(r: Sched | null): string {
  if (!r) return 'none';
  if (r.every !== 1) return 'custom';
  if (r.times) return r.unit;
  return r.unit === 'week' && r.days ? 'days' : 'custom';
}

// What a custom recurrence falls on, for its unit: weekdays, a day or weekday of the month, or any days a number of times.
export function repeatOnOptions(unit: string): Record<string, string> {
  if (unit === 'week') return { days: t('f.onDays'), times: t('f.onTimes') };
  if (unit !== 'month') return {};
  return { day: t('f.onMonthDay'), lastDay: t('f.onLastDay'), nth: t('f.onNth'), times: t('f.onTimes') };
}
// The n-th choices for a monthly weekday; a fifth only for older routines that use one.
export const nthOptions = (nth: number | undefined) =>
  Object.fromEntries([1, 2, 3, 4, ...(nth === 5 ? [5] : []), -1].map(n => [n, nthWord(n, 0)]));

// The n-th weekday a new monthly routine takes from a date: its fifth is offered as the last.
const startNth = (d: ISODate) => (nthInMonth(d) > 4 ? -1 : nthInMonth(d));

export const formStart = () => parseDateInput($<HTMLInputElement>('#f-startDate')?.value || '') || today();

export function repeatFields(a: New<Activity>) {
  const r = isRoutine(a) ? sched(a) : null;
  const start = a.startDate || today();
  // A new routine starts as a number of times a week.
  const mode = ['routine', 'listRoutine'].includes(a.links?.repeat as string) ? 'week' : repeatPreset(r);
  const unit = r?.unit || 'week';
  const on = r?.times ? 'times' : unit === 'week' ? 'days' : r?.on || 'day';
  // A monthly day or n-th weekday, the start's until chosen (updateRepeatFields follows the start date).
  const month = r?.unit === 'month' && !r.times ? r : monthRule({ on: 'day' } as Sched, start);
  const nthPick = {
    ...month,
    ...monthRule({ on: 'nth', nth: startNth(start) } as Sched, start),
    ...(month.on === 'nth' ? month : {}),
  };
  const weekdays = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [i, weekdayName(i, 'long')]));
  const picked = r?.unit === 'month' && !r.times ? 'data-picked' : '';
  const days = r?.days || [weekday(start)];
  // Every routine ends, on a day or after a number of times; one that never did is asked for a day.
  const ends = r?.count ? 'after' : 'on';
  const toggles = [0, 1, 2, 3, 4, 5, 6]
    .map(
      i =>
        `<button type="button" class="chip day-toggle" data-day="${i}" aria-pressed="${days.includes(i)}" aria-label="${esc(weekdayName(i, 'long'))}">${esc(weekdayName(i, 'narrow'))}</button>`,
    )
    .join('');
  const radio = (value: string, label: string) =>
    `<label class="rep-radio"><input type="radio" name="ends" value="${value}" ${ends === value ? 'checked' : ''}> ${label}</label>`;
  let stats = '';
  if (r && a.id) {
    const streak = routineStreak(a as Routine),
      kept = consistency(a as Routine);
    stats = [
      tp('rt.checkins', Object.values(a.checkins || {}).filter(v => v === 1).length),
      streak.n ? streakText(streak) : '',
      kept !== null ? t('rt.consistency', { pct: `${Math.round(kept * 100)} %` }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const presets = {
    none: t('f.repeatNone'),
    week: t('f.repeatWeek'),
    month: t('f.repeatMonth'),
    days: t('f.repeatDays'),
    custom: t('f.repeatCustom'),
  };
  // Unit labels follow the interval; updateRepeatFields fills them in.
  const units = Object.fromEntries(['day', 'week', 'month', 'year'].map(u => [u, '']));
  return `<div class="repeat-box">
    ${field('repeat', t('f.repeat'), select('repeat', presets, mode), t('f.repeatHint'))}
    <div id="repeatCustom" class="rep-custom">
      <div class="field" data-field="every"><label for="f-every">${t('f.every')}</label>
        <div class="rep-every">${num('every', r?.every ?? 1)}${select('unit', units, unit).replace('<select', `<select aria-label="${esc(t('f.unit'))}"`)}</div><div class="err"></div></div>
      ${field('on', t('f.on'), select('on', repeatOnOptions(unit), on))}
      <div id="repMonthDay">${field('monthDay', t('f.monthDay'), num('monthDay', month.on === 'day' ? month.day : monthDay(start)).replace('<input', `<input ${picked}`), t('f.monthDayHint'))}</div>
      <div id="repNth" class="field" data-field="nth"><label for="f-nth">${t('f.nthLabel')}</label>
        <div class="rep-nth">${select('nth', nthOptions(nthPick.nth), String(nthPick.nth)).replace('<select', `<select ${picked}`)}${select('weekday', weekdays, String(nthPick.weekday)).replace('<select', `<select aria-label="${esc(t('f.weekday'))}" ${picked}`)}</div><div class="err"></div></div>
    </div>
    <div id="repDays">${field('days', t('f.days'), `<div class="day-toggles" role="group" aria-label="${esc(t('f.days'))}">${toggles}</div><input type="hidden" name="days" value="${days.join(',')}">`)}</div>
    <div id="repTimes">${field('times', t('f.times'), num('times', r?.times ?? 3), '<span id="timesHint"></span>')}</div>
    <div id="repMakeUp" class="field" data-field="makeUp"><label class="rep-check"><input type="checkbox" id="f-makeUp" name="makeUp" ${r?.makeUp ? 'checked' : ''}> ${t('f.makeUp')}</label><div class="err"></div><div class="hint">${t('f.makeUpHint')}</div></div>
    <fieldset id="repeatEnds" class="rep-ends"><legend class="label">${t('f.ends')}</legend>
      <div class="field rep-end" data-field="endDate">${radio('on', t('f.endsOn'))}${date('endDate', r?.count ? '' : a.dueDate)}<div class="err"></div></div>
      <div class="field rep-end" data-field="count">${radio('after', t('f.endsAfter'))}${num('count', r?.count ?? 10)}<span id="countUnit"></span><div class="err"></div></div>
    </fieldset>
    ${stats ? `<p class="hint rt-stats">${esc(stats)}</p>` : ''}
  </div>`;
}

// A routine has no status or due date (when it ends takes its place); only the fields its kind of
// repeat needs show, and the labels follow the start date and the interval.
export function updateRepeatFields(e?: Event) {
  const sel = $<HTMLSelectElement>('#f-repeat');
  if (!sel) return;
  const unitSel = $<HTMLSelectElement>('#f-unit'),
    onSel = $<HTMLSelectElement>('#f-on');
  // Switching from a common kind to custom starts from what it was.
  const was = REPEAT_PRESETS[sel.dataset.prev!];
  if (e?.target === sel && sel.value === 'custom' && was) {
    unitSel.value = was.unit;
    onSel.dataset.want = was.on;
  }
  // Turning an activity into a routine, or back, carries its end date across when the other is empty.
  const flip = e?.target === sel && (sel.dataset.prev === 'none') !== (sel.value === 'none');
  if (flip) {
    const [from, to] = sel.value === 'none' ? ['#f-endDate', '#f-dueDate'] : ['#f-dueDate', '#f-endDate'];
    if ($<HTMLInputElement>(from).value.trim() && !$<HTMLInputElement>(to).value.trim())
      $<HTMLInputElement>(to).value = $<HTMLInputElement>(from).value;
  }
  sel.dataset.prev = sel.value;
  // A routine runs from its start date: choosing one fills an empty start with today, in plain sight.
  if (e?.target === sel && sel.value !== 'none' && !$<HTMLInputElement>('#f-startDate').value.trim())
    $<HTMLInputElement>('#f-startDate').value = dateInput(today());
  const mode = sel.value,
    preset = REPEAT_PRESETS[mode],
    start = formStart();
  const every = preset ? 1 : Math.max(1, parseInt($<HTMLInputElement>('#f-every').value, 10) || 1);
  [...unitSel.options].forEach(o => (o.textContent = tp(('f.unit.' + o.value) as PluralKey, every)));
  const opts = repeatOnOptions(unitSel.value),
    want = onSel.dataset.want || onSel.value;
  delete onSel.dataset.want;
  onSel.innerHTML = Object.entries(opts)
    .map(([k, l]) => `<option value="${k}">${esc(l)}</option>`)
    .join('');
  onSel.value = want in opts ? want : Object.keys(opts)[0] || '';
  const { unit, on } = preset || (mode === 'custom' ? { unit: unitSel.value, on: onSel.value } : {});
  // Until chosen by hand, the monthly day and weekday follow the start date.
  if ((e?.target as HTMLElement | undefined)?.id === 'f-startDate') {
    const d = $<HTMLInputElement>('#f-monthDay'),
      n = $<HTMLSelectElement>('#f-nth'),
      w = $<HTMLSelectElement>('#f-weekday');
    if (!d.hasAttribute('data-picked')) d.value = String(monthDay(start));
    if (!n.hasAttribute('data-picked') && !w.hasAttribute('data-picked')) {
      n.value = String(startNth(start));
      w.value = String(weekday(start));
    }
  }
  $('#repeatCustom').hidden = mode !== 'custom';
  $('#repMonthDay').hidden = !(unit === 'month' && on === 'day');
  $('#repNth').hidden = !(unit === 'month' && on === 'nth');
  modal.querySelector<HTMLElement>('[data-field="on"]')!.hidden = !onSel.options.length;
  $('#repDays').hidden = !(unit === 'week' && on === 'days');
  $('#repTimes').hidden = on !== 'times';
  // Only set days can be made up on another day.
  $('#repMakeUp').hidden = mode === 'none' || on === 'times';
  $('#timesHint').textContent = t('f.timesHint', { every: tp(('rt.every.' + unit) as PluralKey, every) });
  $('#countUnit').textContent = tp(
    'f.endsCount',
    Math.max(1, parseInt($<HTMLInputElement>('#f-count').value, 10) || 1),
  );
  $('#repeatEnds').hidden = mode === 'none';
  const status = modal.querySelector<HTMLElement>('[data-field="status"]');
  if (status) status.hidden = mode !== 'none';
  // A list routine's items are ticked off each day on its card, not in the form.
  $('#listRows')?.classList.toggle('no-ticks', mode !== 'none');
  updateListDone();
  modal.querySelector<HTMLElement>('[data-field="dueDate"]')!.hidden = mode !== 'none';
}

// The recurrence the form describes, or an error for one of its fields.
export function readRepeat(v: FormVals, start: ISODate): { repeat?: Repeat; dueDate?: ISODate; errors?: Errors } {
  if (v.repeat === 'none') return {};
  const int = (x: string, max: number) => {
    const n = Number(x);
    return Number.isInteger(n) && n >= 1 && n <= max ? n : 0;
  };
  const { unit, on } = REPEAT_PRESETS[v.repeat] || v;
  const every = REPEAT_PRESETS[v.repeat] ? 1 : int(v.every, 99);
  if (!every) return { errors: { every: t('err.times', { max: 99 }) } };
  const repeat = { every, unit } as Repeat;
  if (on === 'times') {
    const max = every * (unit === 'week' ? 7 : 31),
      times = int(v.times, max);
    if (!times) return { errors: { times: t('err.times', { max }) } };
    repeat.times = times;
  } else if (unit === 'week') {
    const days = String(v.days || '')
      .split(',')
      .filter(Boolean)
      .map(Number)
      .sort();
    if (!days.length) return { errors: { days: t('err.days') } };
    repeat.days = days;
  } else if (unit === 'month') {
    repeat.on = on as Repeat['on'];
    if (on === 'day') {
      const day = int(v.monthDay, 31);
      if (!day) return { errors: { monthDay: t('err.times', { max: 31 }) } };
      repeat.day = day;
    }
    if (on === 'nth') Object.assign(repeat, { nth: Number(v.nth), weekday: Number(v.weekday) });
  }
  if (on !== 'times' && v.makeUp) repeat.makeUp = true;
  let dueDate = '';
  if (v.ends !== 'after') {
    if (!v.endDate) return { errors: { endDate: t('err.endDate') } };
    if (v.endDate < start) return { errors: { endDate: t('err.startAfterDue') } };
    dueDate = v.endDate;
  } else if (v.ends === 'after') {
    const count = int(v.count, 999);
    if (!count) return { errors: { count: t('err.times', { max: 999 }) } };
    repeat.count = count;
    dueDate = lastOccurrence({ repeat, startDate: start } as Routine, count);
  }
  return { repeat, dueDate };
}
