/** Each plan's filters, kept on this device (preference `planFilters`, by plan id) for good. */
import { STORAGE_KEY, prefs } from './prefs';
import { userStorage } from './users';
import { noFilters, plans, ui, type PlanFilters } from './state';

type Stored = Record<string, Partial<PlanFilters>>;
const KEYS = Object.keys(noFilters()) as (keyof PlanFilters)[];

function stored(): Stored {
  const v = prefs.get<unknown>('planFilters');
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Stored) : {};
}

// The filters a plan was left with; '' (no filter) for any not set or not text.
export function filtersOf(planId: string): PlanFilters {
  const f = stored()[planId],
    out = noFilters();
  if (f && typeof f === 'object') KEYS.forEach(k => typeof f[k] === 'string' && (out[k] = f[k]));
  return out;
}

// Keeps the open plan's filters (after each draw, and before another plan opens). Only those set
// are stored, plans deleted since are dropped, and nothing is written when nothing changed.
export function rememberFilters() {
  if (!plans.current) return;
  const before = stored(),
    set = Object.fromEntries(KEYS.filter(k => ui[k]).map(k => [k, ui[k]])),
    next: Stored = { ...before, [plans.current]: set };
  Object.keys(next).forEach(id => {
    if (!plans.list.some(p => p.id === id) || !Object.keys(next[id] || {}).length) delete next[id];
  });
  if (JSON.stringify(next) !== JSON.stringify(before)) prefs.set('planFilters', next);
}

// At start: the open plan's filters. Before these were kept (2026-12) one category was kept for all
// plans (preference `category`); the first start after gives it to the open plan and removes it.
export function restoreFilters() {
  if (!plans.current) return;
  Object.assign(ui, filtersOf(plans.current));
  const old = prefs.get<unknown>('category');
  if (old === undefined) return;
  if (typeof old === 'string' && old && !stored()[plans.current]) ui.category = old;
  try {
    userStorage.removeItem(`${STORAGE_KEY}.category`);
  } catch (e) {
    /* ignore */
  }
}
