import { test, expect } from '@playwright/test';

import { precision, loadPyodide, newSheet, parseLatexFloat } from './utility.mjs';

let page;

// loading pyodide takes a long time (especially in resource constrained CI environments)
// load page once and use for all tests in this file
test.beforeAll(async ({ browser }) => {page = await loadPyodide(browser, page);} );

// give each test a blank sheet to start with (this doesn't reload pyodide)
test.beforeEach(async () => {await newSheet(page)});


test('Test autosave checkpoints', async ({ browserName }) => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  while (!page.url().includes('temp-checkpoint')) {
    await page.waitForTimeout(200);
  }

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'New Title');
  await page.keyboard.press('Escape');

  await page.locator('#cell-0 >> math-field.editable').type('1=');

  let previousUrl = page.url();

  // wait until checkpoint is saved
  while (page.url() === previousUrl) {
    await page.waitForTimeout(200);
  }
  previousUrl = page.url();
  const firstHash = previousUrl;

  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+"+A");
  await page.locator('#cell-0 >> math-field.editable').type('2=');

  await page.keyboard.press('Escape');

  // wait until checkpoint is saved
  while (page.url() === previousUrl) {
    await page.waitForTimeout(200);
  }
  previousUrl = page.url();
  const secondHash = previousUrl;

  // make sure page is still their on reload
  await page.reload();
  
  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  let content = await page.locator('#result-value-0').textContent();
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  
  // make sure old checkpoint was deleted
  await page.goto(firstHash);
  await expect(page.getByText("does not exist on this browser")).toBeVisible();

  // reload checkpoint that's still available
  await page.goto(secondHash);
  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  content = await page.locator('#result-value-0').textContent();
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  
  // undo everything and make sure undo history is maintained, included the reference saved point
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(page.locator('#result-value-0')).not.toBeVisible();
  
  await page.getByRole('button', { name: 'Undo Edit Sheet Title' }).click();
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();
});