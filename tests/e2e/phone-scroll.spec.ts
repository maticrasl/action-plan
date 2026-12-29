/** Playwright: what a phone's page scroll does: ticking leaves it alone, turning the phone keeps the same item on top. */
import { expect, test, type Page } from '@playwright/test';
import { DIST, quietStart, serve } from './serve';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

let app: Awaited<ReturnType<typeof serve>>;
test.beforeAll(async () => {
  app = await serve(DIST);
});
test.afterAll(() => app.close());

// The sample plan on a fixed Wednesday, in one view.
async function sample(page: Page, view: string) {
  await quietStart(page);
  await page.clock.setFixedTime(new Date('2026-11-18T12:00:00'));
  await page.goto(app.url);
  await page.locator('[data-sample]').first().tap();
  const button = view === 'guide' ? '#helpBtn' : `.nav-item[data-view="${view}"]`;
  await page.evaluate(sel => document.querySelector<HTMLElement>(sel)!.click(), button);
}
const turn = async (page: Page, sideways: boolean) => {
  await page.setViewportSize(sideways ? { width: 844, height: 390 } : { width: 390, height: 844 });
  await page.waitForTimeout(500); // the graphs redraw at the new width a moment later
};

test('ticking a routine leaves the page where it is, though its card moves down', async ({ page }) => {
  await sample(page, 'activities');
  // Enough routines due today that a ticked one goes down past the others.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      k => k.startsWith('actionplan.plan.') && localStorage[k].includes('"repeat"'),
    )!;
    const plan = JSON.parse(localStorage[key]);
    for (let i = 0; i < 8; i++)
      plan.activities.push({
        id: `r${i}`,
        title: `Daily ${i}`,
        status: 'todo',
        startDate: '2026-11-18',
        repeat: { every: 1, unit: 'day' },
      });
    localStorage[key] = JSON.stringify(plan);
  });
  await page.reload();
  const day = page.locator('.routine-grid [data-checkin][data-date="2026-11-18"][aria-pressed="false"]').first();
  const id = await day.getAttribute('data-checkin');
  await day.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 300));
  const place = () =>
    page
      .locator(`.card[data-open="${id}"]`)
      .evaluate(el => ({ y: Math.round(scrollY), top: el.getBoundingClientRect().top + scrollY }));
  const before = await place();
  await page.locator(`[data-checkin="${id}"][data-date="2026-11-18"]`).tap();
  const ticked = page.locator(`[data-checkin="${id}"][data-date="2026-11-18"]`);
  await expect(ticked).toHaveAttribute('aria-pressed', 'true');
  await expect(ticked).toBeFocused();
  const after = await place();
  expect(after.top).toBeGreaterThan(before.top + 600); // out of sight: focusing it used to scroll there
  expect(after.y).toBe(before.y);
});

for (const [view, sel] of [
  ['dashboard', '.routine-row .check'],
  ['dashboard', '.row [data-cycle]'],
  ['activities', '[data-li-tick]'],
  ['activities', '.acts [data-cycle]'],
])
  test(`ticking leaves the page where it is: ${view} ${sel}`, async ({ page }) => {
    await sample(page, view);
    const box = page.locator(`#view ${sel}`).last();
    await box.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 300));
    const y = await page.evaluate(() => scrollY);
    expect(y).toBeGreaterThan(50);
    await box.tap();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  });

// How far under the top bar (or the screen's edge, where the bar scrolls away) one item starts.
const gap = (page: Page, sel: string, n: number) =>
  page.evaluate(
    ([sel, n]) => {
      const bar = document.querySelector('.topbar')!,
        line = getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : 0;
      return Math.round(document.querySelectorAll(sel as string)[n as number].getBoundingClientRect().top - line);
    },
    [sel, n],
  );

for (const [view, sel] of [
  ['dashboard', '#view .card'],
  ['goals', '#view .card'],
  ['activities', '#view .acts .card'],
  ['graphs', '#view [data-gr]'],
  ['guide', '#view [data-art]'],
])
  test(`turning the phone keeps the same item on top: ${view}`, async ({ page }) => {
    await sample(page, view);
    const n = Math.floor((await page.locator(sel).count()) / 2);
    const at = await gap(page, sel, n);
    await page.evaluate(by => scrollBy(0, by), at - 4);
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => Math.round(scrollY));
    expect(y).toBeGreaterThan(300);
    expect(await gap(page, sel, n)).toBe(4);
    await turn(page, true);
    expect(Math.abs((await gap(page, sel, n)) - 4)).toBeLessThan(3);
    await turn(page, false);
    expect(Math.abs((await gap(page, sel, n)) - 4)).toBeLessThan(3);
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(3);
  });

test('turning the phone at the top of the page stays at the top', async ({ page }) => {
  await sample(page, 'goals');
  await turn(page, true);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('turning the phone keeps the timeline where it was scrolled', async ({ page }) => {
  await sample(page, 'timeline');
  const row = '.tl-body .tl-row';
  const n = Math.floor((await page.locator(row).count()) / 2);
  const at = await gap(page, row, n);
  await page.evaluate(by => document.querySelector('.main')!.scrollBy(0, by), at - 200);
  await page.waitForTimeout(300);
  const top = () => page.evaluate(() => Math.round(document.querySelector('.main')!.scrollTop));
  const before = await top();
  expect(before).toBeGreaterThan(100);
  await turn(page, true);
  expect(await top()).toBeGreaterThan(before / 2);
  await turn(page, false);
  expect(Math.abs((await top()) - before)).toBeLessThan(80);
});
