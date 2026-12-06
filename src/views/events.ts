/** The views' click, input and change listeners on #view and the Add button, in one dispatcher each. */
import { db } from '../core/state';
import { ACTIVITY_STATUS } from '../core/model';
import { blockers } from '../core/progress';
import { tickToast, toast } from '../ui/toast';
import { t } from '../i18n/index';
import { save } from '../store/plans';
import { $, itemCount, viewEl } from '../ui/dom';
import { ui, type Ui } from '../store/state';
import { openForm, type FormKind } from '../ui/forms/form';
import { openNotes } from '../ui/forms/notes';
import { ctxMenu } from '../ui/menu';
import { prefs } from '../store/prefs';
import { toggleFold } from '../store/map-fold';
import type { FoldKind } from '../core/map-fold';
import { shiftRoutineWeek, tickListItem, toggleCheckin, toggleListDone, toggleListFold } from './routines';
import { findEntity } from '../core/relations';
import { loadSample } from '../ui/sample';
import { openTemplates } from '../ui/templates-dialog';
import { setToggle } from '../ui/settings';
import { GOAL_FILTERS, type GoalFilterTarget } from './filters';
import { VIEWS, render } from './index';
import { linkItems } from './map/link';
import { zoomMap } from './map/zoom';
import { nodeId, openAddMenu } from './map/menu';
import { removeRelation } from './map/render';
import { removeMeasurement } from './graphs/states';
import { removeEntry, setGraphScale } from './graphs/sums';
import { fillWork } from './graphs/working';
import { foldAllTl, toggleTlFold } from './timeline/rows';
import { barByName } from './timeline/drag';
import { openStateValue } from '../ui/state-value';
import { openReplan } from '../ui/replan';
import { openDiscovery } from '../ui/discovery';
import { logClick, reviewClick, setLogScope } from './review';
import { saveDraft } from './review-frame';
import { todayClick } from './today';
import { showVision } from './visions';
import { areasClick } from './areas';
import { plans } from '../store/state';
import { inPlan } from '../ui/render';
import { openIn } from './focus';

export let lastNodeClick: { id: string | null; t: number } = { id: null, t: 0 };
export function setLastNodeClick(v: typeof lastNodeClick) {
  lastNodeClick = v;
}

export function cycleStatus(id: string) {
  const a = db.activities.find(x => x.id === id);
  if (!a) return;
  const next = ACTIVITY_STATUS[(ACTIVITY_STATUS.indexOf(a.status) + 1) % ACTIVITY_STATUS.length];
  const waits = blockers(a);
  if (next === 'done' && waits.length) toast(t('acts.notDone', { name: waits[0].title }));
  else if (next === 'done') tickToast(a);
  a.status = next;
  save();
  render();
}

$('#addBtn').addEventListener('click', e => {
  const kind = VIEWS[ui.view].add;
  if (kind !== 'item') return openForm(kind);
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  openAddMenu(r.right, r.bottom + 6, e.detail === 0);
  // Lined up with the button's right edge; above it when the button floats at the bottom (phones).
  const m = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = `${Math.max(8, Math.min(r.right - m.width, innerWidth - m.width - 8))}px`;
  ctxMenu.style.top = `${Math.max(8, Math.min(r.top > innerHeight / 2 ? r.top - m.height - 6 : r.bottom + 6, innerHeight - m.height - 8))}px`;
});

viewEl.addEventListener('click', e => {
  // A fold inside a card (a vision's future to avoid) opens and closes by itself, not the card's form.
  if ((e.target as HTMLElement).closest('details.vis-avoid')) return;
  const el = (e.target as HTMLElement).closest<HTMLElement>(
    '[data-li-fold],[data-li-show-done],[data-tl-fold],[data-tl-fold-all],[data-rel-open],[data-rel-remove],[data-rt-week],[data-checkin],[data-li-tick],[data-add-amount],[data-del-measure],[data-del-entry],[data-gr-scale],[data-cycle],[data-notes],[data-open],[data-new],[data-sample],[data-templates],[data-goal-filter],[data-rel-edit],[data-map-node],[data-tl-node],[data-map-clear],[data-map-fold],[data-hide-done],[data-hide-visions],[data-category],[data-tl-zoom],[data-tl-deps],[data-map-zoom],[data-next-more],[data-replan],[data-log],[data-today],[data-show-vision],[data-los-next],[data-vis-mode],[data-area-new],[data-area-hide],[data-area-rename],[data-disc],[data-review]',
  );
  // While linking by tapping, a box finishes the link and anything else (but zooming) cancels it.
  if (ui.mapLinkFrom && !(e.target as HTMLElement).closest('[data-map-zoom]')) {
    const from = ui.mapLinkFrom,
      to = el?.dataset.mapNode;
    e.stopPropagation();
    ui.mapLinkFrom = null;
    render();
    if (to && to !== from) linkItems(from, to);
    return;
  }
  if (!el) {
    // Clicking empty space in the map clears what is selected there; in the timeline, anywhere in the
    // view (its filters bar too) but on a control.
    const target = e.target as HTMLElement,
      empty =
        target.closest('.map-wrap, .tl-scroll') ||
        (ui.view === 'timeline' && !target.closest('button, a, input, select, textarea, label, summary, dialog'));
    if (empty && (ui.mapSelected || ui.mapRel)) {
      ui.mapSelected = ui.mapRel = null;
      render();
    }
    return;
  }
  e.stopPropagation();
  // A row on Today from a plan that is not open: its title opens that plan, the rest acts on it there.
  const plan = el.closest<HTMLElement>('[data-in-plan]')?.dataset.inPlan;
  if (plan && plan !== plans.current) {
    if (el.dataset.open) return openIn(plan, el.dataset.open);
    const again = Object.entries(el.dataset)
      .map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v!)}"]`)
      .join('');
    inPlan(plan, () => act(el, e));
    // Drawn anew after the action: the keyboard stays on the same button (unless a popover took it).
    const f = document.activeElement;
    if (!f || f === document.body || !f.isConnected) $<HTMLElement>(again)?.focus({ preventScroll: true });
    return;
  }
  act(el, e);
});

function act(el: HTMLElement, e: MouseEvent) {
  if (el.dataset.liFold) return toggleListFold(el.dataset.liFold);
  if (el.dataset.liShowDone) return toggleListDone(el.dataset.liShowDone);
  if (el.dataset.tlFold) return toggleTlFold(el.dataset.tlFold);
  if (el.dataset.tlFoldAll) return foldAllTl(el.dataset.tlFoldAll === 'collapse');
  if (el.dataset.relOpen) return openForm('relation', el.dataset.relOpen);
  if (el.dataset.relRemove) return removeRelation(el.dataset.relRemove);
  if (el.hasAttribute('data-replan')) return openReplan();
  if (el.hasAttribute('data-disc')) return openDiscovery();
  if (el.dataset.log) return logClick(el);
  if (el.dataset.review) return reviewClick(el);
  if (el.dataset.today) return todayClick(el);
  if (el.dataset.showVision) return showVision(el.dataset.showVision);
  if (areasClick(el)) return;
  if (el.dataset.losNext) return openForm('goal', null, { visions: [el.dataset.losNext] });
  if (el.hasAttribute('data-next-more')) {
    ui.nextAll = !ui.nextAll;
    prefs.set('nextAll', ui.nextAll);
    render();
    // Keep the page where it is; the button moves to the end of the list.
    return $('[data-next-more]')?.focus({ preventScroll: true });
  }
  if (el.dataset.rtWeek)
    return (el as HTMLButtonElement).disabled || shiftRoutineWeek(el.dataset.rtWeek, Number(el.dataset.dir));
  if (el.dataset.checkin) return toggleCheckin(el.dataset.checkin, el.dataset.date!, el);
  if (el.dataset.liTick) return tickListItem(el.dataset.liTick, el.dataset.li!, el.dataset.date);
  if (el.dataset.addAmount) return openStateValue(el.dataset.addAmount, el);
  if (el.dataset.delMeasure) return removeMeasurement(el.dataset.delMeasure, el.dataset.date!);
  if (el.dataset.delEntry) return removeEntry(el.dataset.delEntry, el.dataset.entry!);
  if (el.dataset.grScale) return setGraphScale(el.dataset.state!, el.dataset.grScale);
  if (el.dataset.cycle) return cycleStatus(el.dataset.cycle);
  if (el.dataset.notes) return openNotes(el.dataset.notes);
  if (el.dataset.open) {
    const ent = findEntity(el.dataset.open);
    if (ent?.kind === 'state' && el.matches('.card')) return openStateValue(ent.item.id, el);
    return ent && openForm(ent.kind, ent.item.id);
  }
  if (el.dataset.new)
    return el.dataset.new === 'relation' && itemCount() < 2
      ? toast(t('err.needTwo'))
      : openForm(el.dataset.new as FormKind);
  if (el.hasAttribute('data-sample')) return loadSample();
  if (el.hasAttribute('data-templates')) return openTemplates();
  if (el.dataset.goalFilter) {
    ui.goalFilter = el.dataset.goalFilter as Ui['goalFilter'];
    return render();
  }
  if (el.dataset.relEdit) {
    if (ui.mapRel === el.dataset.relEdit) return openForm('relation', el.dataset.relEdit);
    Object.assign(ui, { mapRel: el.dataset.relEdit, mapSelected: null });
    return render();
  }
  if (el.dataset.category !== undefined) {
    ui.category = ui.category === el.dataset.category ? '' : el.dataset.category;
    return render();
  }
  if (el.dataset.mapZoom) {
    const wrap = $('.map-wrap'),
      r = wrap.getBoundingClientRect();
    const scale = { in: ui.mapScale * 1.25, out: ui.mapScale / 1.25, reset: 1 }[
      el.dataset.mapZoom as 'in' | 'out' | 'reset'
    ];
    return zoomMap(scale, r.left + wrap.clientWidth / 2, r.top + wrap.clientHeight / 2);
  }
  const node = nodeId(el);
  if (node) {
    // A second click on the same item soon after opens it. The map is redrawn between the clicks, so the
    // browser's own dblclick may not arrive; keyboard clicks (detail 0) never count.
    const now = performance.now(),
      double = e.detail > 0 && lastNodeClick.id === node && now - lastNodeClick.t < 450;
    lastNodeClick = e.detail > 0 && !double ? { id: node, t: now } : { id: null, t: 0 };
    ui.mapRel = null;
    // In the timeline, clicking the bar itself (the part that changes) also lets its dates be dragged.
    const dates = !!(e.target as HTMLElement).closest('.tl-bar, .tl-milestone, .tl-grip') || !!barByName(e);
    if (double) {
      ui.mapSelected = node;
      render();
      const ent = findEntity(node);
      return ent && openForm(ent.kind, node);
    }
    // A second click on the same part deselects; the other part switches between the two.
    const same = ui.mapSelected === node && (ui.tlDates === node) === dates;
    ui.mapSelected = same ? null : node;
    ui.tlDates = !same && dates ? node : null;
    return render();
  }
  if (el.hasAttribute('data-map-clear')) {
    ui.mapSelected = ui.mapRel = null;
    return render();
  }
  if (el.dataset.mapFold) {
    toggleFold(el.dataset.mapFold as FoldKind);
    return render();
  }
  if (el.hasAttribute('data-hide-done')) return setToggle('hideDone', !ui.hideDone);
  if (el.hasAttribute('data-hide-visions')) return setToggle('hideVisions', !ui.hideVisions);
}

// Toggle does not bubble; caught on the way down. Is it working? is worked out only when opened.
viewEl.addEventListener(
  'toggle',
  e => (e.target as Element).matches?.('.gr-work') && fillWork(e.target as HTMLDetailsElement),
  true,
);
viewEl.addEventListener('input', e => {
  // A review's text is kept as a draft while typing (feature 14).
  const box = e.target as HTMLTextAreaElement;
  if (box.matches('[data-rv-text]')) return saveDraft(box.dataset.period!, box.dataset.rvText!, box.value);
  if ((e.target as HTMLInputElement).matches('[data-search]')) {
    ui.search = (e.target as HTMLInputElement).value;
    const pos = (e.target as HTMLInputElement).selectionStart;
    render();
    const box = $<HTMLInputElement>('[data-search]');
    box.focus();
    box.setSelectionRange(pos, pos);
  }
});
viewEl.addEventListener('change', e => {
  const sel = e.target as HTMLSelectElement;
  if (sel.matches('[data-goal-select]')) {
    ui[GOAL_FILTERS[sel.dataset.goalSelect as GoalFilterTarget]] = sel.value;
    ui.mapRefocus = true;
    render();
  }
  if (sel.matches('[data-log-scope]')) setLogScope(sel.value);
  if (sel.matches('[data-category-select]')) {
    ui.category = sel.value;
    render();
  }
});
