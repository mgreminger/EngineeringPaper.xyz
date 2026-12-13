import { test, expect } from '@playwright/test';

import { precision, loadPyodide, newSheet, parseLatexFloat } from './utility.mjs';

let page;

// loading pyodide takes a long time (especially in resource constrained CI environments)
// load page once and use for all tests in this file
test.beforeAll(async ({ browser }) => {page = await loadPyodide(browser, page);} );

// give each test a blank sheet to start with (this doesn't reload pyodide)
test.beforeEach(async () => {await newSheet(page)});


test('Test autosave checkpoints', async ({ browserName }) => {
  while (!page.url().includes('temp-checkpoint')) {
    await page.waitForTimeout(200);
  }

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'New Title');

  await page.setLatex(0, '1=');

  let previousUrl = page.url();

  // wait until checkpoint is saved
  while (page.url() === previousUrl) {
    await page.waitForTimeout(200);
  }
  previousUrl = page.url();
  const firstHash = previousUrl;

  await page.setLatex(0, '2=');


  // wait until checkpoint is saved
  while (page.url() === previousUrl) {
    await page.waitForTimeout(200);
  }
  previousUrl = page.url();
  const secondHash = previousUrl;

  // make sure page is still their on reload
  await page.reload();
  
  await page.waitForSelector('.status-footer', { state: 'detached' });
  let content = await page.locator('#result-value-0').textContent();
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  
  // make sure old checkpoint was deleted
  await page.goto(firstHash);
  await expect(page.getByText("does not exist on this browser")).toBeVisible();
});