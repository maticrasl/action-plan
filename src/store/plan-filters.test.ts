import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { memoryStorage } from './memory-storage';
import { filtersOf, rememberFilters, restoreFilters } from './plan-filters';
import { freshUi, noFilters, setPlans, ui } from './state';

const KEY = 'actionplan.v1.planFilters';
let storage: ReturnType<typeof memoryStorage>;
beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
  Object.assign(ui, freshUi());
  setPlans({
    current: 'a',
    list: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('plan filters', () => {
  test('a plan never filtered has none', () => {
    expect(filtersOf('a')).toEqual(noFilters());
  });

  test('the open plan keeps its filters on this device, after the app closes too', () => {
    Object.assign(ui, { category: 'Money', timelineGoal: 'g1' });
    rememberFilters();
    Object.assign(ui, freshUi()); // the app closed
    expect(filtersOf('a')).toEqual({ ...noFilters(), category: 'Money', timelineGoal: 'g1' });
    expect(filtersOf('b')).toEqual(noFilters());
  });

  test('each plan has its own; plans deleted since are dropped', () => {
    storage.setItem(KEY, JSON.stringify({ gone: { category: 'X' }, b: { mapGoal: 'g2' } }));
    Object.assign(ui, { category: 'Health' });
    rememberFilters();
    expect(Object.keys(JSON.parse(storage.getItem(KEY)!)).sort()).toEqual(['a', 'b']);
    expect(filtersOf('b')).toEqual({ ...noFilters(), mapGoal: 'g2' });
  });

  test('nothing unfiltered is written', () => {
    rememberFilters();
    expect(storage.getItem(KEY)).toBe(null);
  });

  test('stored values that are not text read as no filter', () => {
    for (const bad of ['[1]', '"x"', 'null', '{broken', '{"a":5}', '{"a":{"category":3,"mapGoal":"g"}}']) {
      storage.setItem(KEY, bad);
      expect(filtersOf('a'), bad).toEqual({ ...noFilters(), ...(bad.includes('mapGoal') ? { mapGoal: 'g' } : {}) });
    }
  });

  test('without an open plan nothing is written', () => {
    setPlans({ current: null, list: [] });
    Object.assign(ui, { category: 'Money' });
    rememberFilters();
    expect(storage.getItem(KEY)).toBe(null);
  });
});

describe('at start', () => {
  test('the open plan gets its filters back', () => {
    storage.setItem(KEY, JSON.stringify({ a: { graphGoal: 'g3' } }));
    restoreFilters();
    expect(ui.graphGoal).toBe('g3');
  });

  test('the one category kept before is taken over once, for the open plan', () => {
    storage.setItem('actionplan.v1.category', '"Health"');
    restoreFilters();
    expect(ui.category).toBe('Health');
    expect(storage.getItem('actionplan.v1.category')).toBe(null);
    Object.assign(ui, { category: '' });
    rememberFilters(); // cleared since
    restoreFilters();
    expect(ui.category).toBe('');
  });
});
