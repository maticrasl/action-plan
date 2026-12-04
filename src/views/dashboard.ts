/** The overview: filters, what is due next, routines due today and goals in progress. */
import { byDeadline, byDueDate, emptyState, itemCount } from '../ui/dom';
import { t } from '../i18n/index';
import { db } from '../core/state';
import { isRoutine, type Routine } from '../core/routines/schedule';
import { today } from '../core/dates';
import { routineToday } from '../core/routines/keeping';
import { ui } from '../store/state';
import { categorySelect, goalSelect, scopeFor } from './filters';
import { routineRow } from './routines';
import { goalCard } from '../ui/goal-card';
import { replanButton } from '../ui/replan';
import { activityRow } from './day-rows';
import { focusCard } from './focus';
import { purposeState } from '../store/visions';
import { setRowPurpose } from '../ui/line-of-sight';

export function renderDashboard() {
  if (!itemCount()) return emptyState(t('dash.emptyTitle'), t('dash.emptyText'), 'goal');

  const scope = scopeFor(ui.dashGoal);
  const active = db.goals
    .filter(g => g.status !== 'achieved' && g.status !== 'paused' && (!scope || scope.goal.has(g.id)))
    .sort(byDeadline);
  const activities = db.activities.filter(a => !scope || scope.activity.has(a.id));
  // Only the routines today still asks for: a set day (or a missed one to make up), or a flexible
  // routine whose week or month is not met yet; not those ticked today, resting or not running.
  const now = today();
  const routines = activities.filter(
    (a): a is Routine => isRoutine(a) && ['due', 'makeUp', 'any'].includes(routineToday(a) as string),
  );
  // Routines have no status of their own: they get their own list.
  const todo = activities.filter(a => !isRoutine(a) && a.status !== 'done').sort(byDueDate);
  // Only active activities: collapsed, those due by today (overdue included); expanded, also the
  // others in progress.
  const due = todo.filter(a => a.dueDate && a.dueDate <= now);
  const going = todo.filter(a => due.includes(a) || a.status === 'doing');
  const next = ui.nextAll ? going : due;
  const more =
    going.length > due.length
      ? `<button type="button" class="list-more" data-next-more aria-expanded="${ui.nextAll}">${
          ui.nextAll ? t('dash.showFewer') : t('dash.showAll', { n: going.length })
        }</button>`
      : '';

  const ps = purposeState();
  setRowPurpose(ps.on ? ps.root!.id : null);
  return `
    <div class="toolbar">
      ${categorySelect()}
      ${goalSelect('dashboard', ui.dashGoal)}
      ${replanButton()}
    </div>
    ${focusCard(undefined, true)}

    <h2 class="section-title">${t('dash.next')} <small>${next.length ? t('dash.sorted') : ''}</small></h2>
    ${
      next.length
        ? `<div class="list">${next.map(activityRow).join('')}${more}</div>`
        : more
          ? `<div class="list"><div class="empty">${t('dash.noneDue')}</div>${more}</div>`
          : `<div class="empty">${t(todo.length ? 'dash.noneActive' : 'dash.allDone')}</div>`
    }

    ${
      routines.length
        ? `<h2 class="section-title">${t('rt.title')} <small>${t('rt.dashHint')}</small></h2>
    <div class="list routine-list">${routines.map(routineRow).join('')}</div>`
        : ''
    }

    <h2 class="section-title">${t('dash.goalsInProgress')} <small>${active.length ? t('dash.clickToEdit') : ''}</small></h2>
    ${active.length ? `<div class="grid">${active.map(goalCard).join('')}</div>` : `<div class="empty">${t('dash.noActive')}</div>`}
  `;
}
