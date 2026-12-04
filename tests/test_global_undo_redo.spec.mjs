import { test, expect } from '@playwright/test';
import { cot, pi, sqrt, tan, cos} from 'mathjs';

import { precision, loadPyodide, newSheet, parseLatexFloat } from './utility.mjs';

let page;

// loading pyodide takes a long time (especially in resource constrained CI environments)
// load page once and use for all tests in this file
test.beforeAll(async ({ browser }) => {page = await loadPyodide(browser, page);} );

// give each test a blank sheet to start with (this doesn't reload pyodide)
test.beforeEach(async () => {await newSheet(page)});


test('Test edit math cell then add call with enter', async () => {
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  await page.locator('#cell-0 >> math-field.editable').type('x=');

  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();

  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('y=');
  await page.keyboard.press('Escape'); 

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe('x');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('y');

  // Undo second cell edit
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  
  content = await page.textContent('#result-value-0');
  expect(content).toBe('x');
  await expect(page.locator('#result-value-1')).not.toBeAttached();
  await expect(page.locator('#cell-1')).toBeAttached();

  // Undo add second cell
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  
  content = await page.textContent('#result-value-0');
  expect(content).toBe('x');
  await expect(page.locator('#result-value-1')).not.toBeAttached();
  await expect(page.locator('#cell-1')).not.toBeAttached();

  // Undo edit first cell
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  
  await expect(page.locator('#result-value-0')).not.toBeAttached();
  await expect(page.locator('#cell-0')).toBeAttached();

  // redo everything
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await expect(page.locator('#save-sheet ~ div.dot')).toBeVisible();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('x');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('y');
});

test('Test plot cell', async () => {
  await page.locator('#cell-0 >> math-field.editable').type('y=x');
  await page.locator('#add-plot-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('y(0<=x<=10)=');
  await page.locator('#cell-1 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').nth(1).type('y(10<=x<=20)=');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(2);

  // undo second plot expression edit
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();

  // there will be a syntax error so no plot traces
  await page.waitForSelector('button:has-text("This field must contain a function query with an input parameter range using the format y(-10 ≤ x ≤ 10)=")');

  // undo adding second plot expression edit
  await page.getByRole('button', { name: 'Undo Add Plot Expression' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);

  // undo editing first expression edit
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();

  await page.waitForSelector('button:has-text("This field must contain a function query with an input parameter range using the format y(-10 ≤ x ≤ 10)=")');

  // undo inserting plot cell
  await page.getByRole('button', { name: 'Undo Insert Plot Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-1')).not.toBeAttached();

  // redo everything
  await page.getByRole('button', { name: 'Redo Insert Plot Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Add Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(2);  
});