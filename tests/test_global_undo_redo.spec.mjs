import { test, expect } from '@playwright/test';
import { cot, pi, sqrt, tan, cos} from 'mathjs';

import { precision, loadPyodide, newSheet, parseLatexFloat } from './utility.mjs';

let page;

// loading pyodide takes a long time (especially in resource constrained CI environments)
// load page once and use for all tests in this file
test.beforeAll(async ({ browser }) => {page = await loadPyodide(browser, page);} );

// give each test a blank sheet to start with (this doesn't reload pyodide)
test.beforeEach(async () => {await newSheet(page)});


test('Test edit math cell then add call with enter undo/redo', async () => {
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

test('Test plot cell undo/redo', async () => {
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

test('Test selector table undo/redo', async () => {
  await page.locator('#cell-0 >> math-field.editable').type('Var1=');

  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('Var2=');

  await page.locator('#add-table-cell').click();

  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Edited ');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Option 3')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.type('5');
  await page.keyboard.press('Tab');
  await page.keyboard.type('6');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe('1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('2');

  await page.locator('#row-radio-2-1').check();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('4');

  await page.locator('#delete-row-2-1').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('2');

  await page.locator('#delete-col-2-0').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('Var1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('2');

  await page.locator('#add-row-docs-2').click();
  await page.locator('.ql-editor').type('Documentation 1');
  await page.locator('#row-radio-2-1').check();
  await page.locator('.ql-editor').type('Documentation 3');

  await page.locator('#add-col-2').click();
  
  await page.locator('#hide-unselected-rows-2').click();

  await page.locator('#show-all-rows-2').click();

  await page.locator('#del-row-docs-2').click();

  // Undo all edits one-by-one
  await page.getByRole('button', { name: 'Undo Delete Selector Table Row Documentation' }).click();
  await expect(page.getByText('Documentation 3')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Show All Selector Table Rows' }).click();
  await expect(page.getByText('Option 1')).not.toBeVisible();

  await page.getByRole('button', { name: 'Undo Hide Unselected Selector Table Rows' }).click();
  await expect(page.getByText('Option 1')).toBeVisible();

  await expect(page.getByText('Var3')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Add Selector Table Column' }).click();
  await expect(page.getByText('Var3')).not.toBeVisible();

  await expect(page.getByText('Documentation 3')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Row Documentation' }).click();
  await expect(page.getByText('Documentation 3')).not.toBeVisible();

  await expect(page.getByText('Documentation 1')).not.toBeVisible();
  await page.getByRole('button', { name: 'Undo Change Selector Table Selected Row' }).click();
  await expect(page.getByText('Documentation 1')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit Selector Table Row Documentation' }).click();
  await expect(page.getByText('Documentation 1')).not.toBeVisible();

  await expect(page.locator('.ql-editor')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Add Selector Table Row Documentation' }).click();
  await expect(page.locator('.ql-editor')).not.toBeVisible();

  await expect(page.locator('#cell-2').getByText('Var1')).not.toBeVisible();
  await page.getByRole('button', { name: 'Undo Delete Selector Table Column' }).click();
  await expect(page.locator('#cell-2').getByText('Var1')).toBeVisible();

  await expect(page.getByText('Edited Option 2')).not.toBeVisible();
  await page.getByRole('button', { name: 'Undo Delete Selector Table Row' }).click();
  await expect(page.getByText('Edited Option 2')).toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('4');

  await page.getByRole('button', { name: 'Undo Change Selector Table Selected Row' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('2');

  await expect(page.locator('#cell-2 math-field').getByText('6')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#cell-2 math-field').getByText('6')).not.toBeVisible();

  await expect(page.locator('#cell-2 math-field').getByText('5')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#cell-2 math-field').getByText('5')).not.toBeVisible();

  await expect(page.getByText('Option 3')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Add Selector Table Row' }).click();
  await expect(page.getByText('Option 3')).not.toBeVisible();

  await expect(page.locator('#cell-2 math-field').getByText('4')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#cell-2 math-field').getByText('4')).not.toBeVisible();

  await expect(page.locator('#cell-2 math-field').getByText('3')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#cell-2 math-field').getByText('3')).not.toBeVisible();

  await expect(page.getByText('Edited Option 2')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Row Label' }).click();
  await expect(page.getByText('Edited Option 2')).not.toBeVisible();

  await expect(page.locator('#grid-cell-2-0-1').getByText('2')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#grid-cell-2-0-1').getByText('2')).not.toBeVisible();

  await expect(page.locator('#grid-cell-2-0-0').getByText('1')).toBeVisible();
  await page.getByRole('button', { name: 'Undo Edit Selector Table Entry' }).click();
  await expect(page.locator('#grid-cell-2-0-0').getByText('1')).not.toBeVisible();

  await page.getByRole('button', { name: 'Undo Insert Selector Table Cell' }).click();
  await expect(page.locator('#cell-2')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('Var1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('Var2');

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  //redo all edits
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Selector Table Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Row Label' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Add Selector Table Row' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Change Selector Table Selected Row' }).click();
  await page.getByRole('button', { name: 'Redo Delete Selector Table Row' }).click();
  await page.getByRole('button', { name: 'Redo Delete Selector Table Column' }).click();
  await page.getByRole('button', { name: 'Redo Add Selector Table Row Documentation' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Row Documentation' }).click();
  await page.getByRole('button', { name: 'Redo Change Selector Table Selected Row' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Row Documentation' }).click();
  await page.getByRole('button', { name: 'Redo Add Selector Table Column' }).click();
  await page.getByRole('button', { name: 'Redo Hide Unselected Selector Table Rows' }).click();
  await page.getByRole('button', { name: 'Redo Show All Selector Table Rows' }).click();
  await page.getByRole('button', { name: 'Redo Delete Selector Table Row Documentation' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('Var1');
  content = await page.textContent('#result-value-1');
  expect(content).toBe('6');
});