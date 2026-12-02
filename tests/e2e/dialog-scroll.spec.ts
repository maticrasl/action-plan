/** Playwright: the wheel over an open dialog scrolls the dialog, never the page behind it. */
import { expect, test } from '@playwright/test';
import { DIST, quietStart, serve } from './serve';

// Short, so both the page and the dialogs scroll.
test.use({ viewport: { width: 1280, height: 420 } });

let app: Awaited<ReturnType<typeof serve>>;
test.beforeAll(async () => {
  app = await serve(DIST);
});
test.afterAll(() => app.close());

const pageScroll = (page: import('@playwright/test').Page) =>
  page.evaluate(() => scrollY);

test('the wheel over a dialog leaves the page where it was, at its ends and when it does not scroll', async ({
  page,
}) => {
  await quietStart(page);
  await page.goto(app.url);
  await page.locator('[data-sample]').first().click();
  await page.locator('.nav [data-view="activities"]').click();
  const canScroll = await page.evaluate(() => {
    return document.documentElement.scrollHeight > innerHeight;
  });
  expect(canScroll, 'the page behind scrolls').toBe(true);

  await page.evaluate(() => scrollTo(0, 300));
  // Recently deleted, empty: nothing in it scrolls.
  await page.evaluate(() => (document.querySelector('#trashBtn') as HTMLElement).click());
  await expect(page.locator('#trash')).toBeVisible();
  await page.mouse.move(640, 200);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(60);
  }
  expect(await pageScroll(page), 'a dialog that does not scroll').toBe(300);
  await page.keyboard.press('Escape');
  expect(await pageScroll(page), 'the page keeps its place').toBe(300);

  // The item form, which scrolls at this height: past its end.
  await page.evaluate(() => (document.querySelector('#addBtn') as HTMLElement).click()); // a real click would scroll to it
  await expect(page.locator('#modal')).toBeVisible();
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(60);
  }
  expect(await pageScroll(page), 'a dialog scrolled past its end').toBe(300);
});
