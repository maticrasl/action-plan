/** Turning the phone: what was at the top of the screen stays there, whatever the new width does to the page. */
import { ui } from '../store/state';
import { $, viewEl } from './dom';

// The browser alone gets this wrong: the page is far shorter sideways, so the same scroll shows
// something else, and the title bar, sticky only upright, takes Chrome to the top of the page with it.

// The element at the top, as its place in the view (a redraw replaces the element itself): `gap` px
// under the top edge, or when it starts above that, `part` of its height is past it.
interface Place {
  view: string;
  path: number[];
  gap: number;
  part: number;
}
let place: Place | null = null; // null: at the top of the page, nothing to keep
let width = 0;
let turnedAt = -Infinity;
let putAt = -1; // the scroll set here; its own scroll event is not the person's
let timer: ReturnType<typeof setTimeout>;

const SETTLE = 120; // ms without scrolling before the place is read
const TURNING = 700; // ms after a turn in which the graphs redraw and the browser may still scroll

// The top edge of what can be read: under the top bar where that sticks.
const edge = () => {
  const bar = $('.topbar');
  return getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : 0;
};
const turning = () => performance.now() - turnedAt < TURNING;

function readPlace() {
  if (innerWidth !== width) return; // a turn on its way: what was read before it counts
  if (scrollY < 1) return void (place = null);
  const top = edge(),
    path: number[] = [];
  let el: Element = viewEl,
    r = el.getBoundingClientRect();
  // Down to the innermost element across the edge, or the first one under it.
  while (r.top < top) {
    const i = [...el.children].findIndex(c => c instanceof HTMLElement && c.getBoundingClientRect().bottom > top + 1);
    if (i < 0) break;
    path.push(i);
    el = el.children[i];
    r = el.getBoundingClientRect();
  }
  place = { view: ui.view, path, gap: Math.max(0, r.top - top), part: Math.max(0, top - r.top) / (r.height || 1) };
}

function putBack() {
  if (!place || place.view !== ui.view) return;
  let el: Element = viewEl;
  for (const i of place.path) el = el.children[i] ?? el;
  const r = el.getBoundingClientRect();
  scrollTo(scrollX, scrollY + r.top + place.part * r.height - edge() - place.gap);
  putAt = scrollY;
}

const readSoon = () => {
  clearTimeout(timer);
  timer = setTimeout(readPlace, SETTLE);
};

// After each draw: the page scrolls back to `y`, where it was before; shortly after a turn (the graphs
// draw themselves again at the new width) to the place kept instead.
export function placeAfterDraw(y: number) {
  if (turning() && place?.view === ui.view) return putBack();
  if (scrollY !== y) scrollTo(scrollX, y);
  readSoon();
}

export function listenPlace() {
  width = innerWidth;
  addEventListener(
    'scroll',
    () => {
      // Kept from before the turn until the person scrolls, so turning back shows the same again.
      if (Math.abs(scrollY - putAt) < 1) return;
      if (turning()) return putBack();
      putAt = -1;
      readSoon();
    },
    { passive: true },
  );
  // A resize that keeps the width is the on-screen keyboard or the browser's own bar.
  addEventListener('resize', () => {
    if (innerWidth === width) return;
    width = innerWidth;
    clearTimeout(timer);
    turnedAt = performance.now();
    putBack();
    timer = setTimeout(putBack, SETTLE); // the cards of Activities take their new heights after this event
  });
}
