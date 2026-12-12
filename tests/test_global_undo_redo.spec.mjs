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

test('Test drag cell to reorder undo/redo', async () => {
  await page.locator('#cell-0 >> math-field.editable').type("0=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type("1=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-2 >> math-field.editable').type("2=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-3 >> math-field.editable').type("3=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-4 >> math-field.editable').type("4=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-5 >> math-field.editable').type("5=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-6 >> math-field.editable').type("6=");

  await page.locator('#cell-container-0 >> button[title="Drag to Move Cell"]')
            .dragTo(page.locator('#cell-container-6 >> button[title="Drag to Move Cell"]'));

  await page.waitForSelector('.status-footer', { state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  // Undo drag cell
  await page.getByRole('button', { name: 'Undo Drag Cell' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  // Redo drag cell
  await page.getByRole('button', { name: 'Redo Drag Cell' }).click();

  await expect(page.locator('#redo')).toBeDisabled();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);
});

test('Test move cell button undo/redo', async () => {
  await page.locator('#cell-0 >> math-field.editable').type("0=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type("1=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-2 >> math-field.editable').type("2=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-3 >> math-field.editable').type("3=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-4 >> math-field.editable').type("4=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-5 >> math-field.editable').type("5=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-6 >> math-field.editable').type("6=");

  await page.locator('#up-3').click();
  await page.locator('#down-5').click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  // Undo the two moves
  await page.getByRole('button', { name: 'Undo Move Cell Down' }).click();
  await page.getByRole('button', { name: 'Undo Move Cell Up' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  // Redo the two moves
  await page.getByRole('button', { name: 'Redo Move Cell Up' }).click();
  await page.getByRole('button', { name: 'Redo Move Cell Down' }).click();

  await expect(page.locator('#redo')).toBeDisabled();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
});

test('Test delete cell undo/redo', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  await page.locator('#cell-0 >> math-field.editable').type("0=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type("1=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-2 >> math-field.editable').type("2=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-3 >> math-field.editable').type("3=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-4 >> math-field.editable').type("4=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-5 >> math-field.editable').type("5=");

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-6 >> math-field.editable').type("6=");

  await page.locator('#delete-3').click();
  
  await page.locator('#cell-4 math-field.editable').click();
  await page.keyboard.press(modifierKey+"+D");

  await page.waitForSelector('.status-footer', { state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  await expect(page.locator('#result-value-5')).not.toBeAttached();

  // Undo the two cell deletes
  await page.getByRole('button', { name: 'Undo Delete Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Delete Math Cell' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-5');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#result-value-6');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  // Redo the two moves
  await page.getByRole('button', { name: 'Redo Delete Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Delete Math Cell' }).click();

  await expect(page.locator('#redo')).toBeDisabled();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0, precision);

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#result-value-4');
  expect(parseLatexFloat(content)).toBeCloseTo(6, precision);

  await expect(page.locator('#result-value-5')).not.toBeAttached();
});

test('Test sheet level settings undo/redo', async () => {
  // first test that automatic simplification is on by default
  await page.setLatex(0, String.raw`pi=`);

  await page.waitForSelector('.status-footer', { state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159265358979');

  // set fixed precision for output
  await page.getByRole('button', { name: /^(?!Undo|Redo).*Sheet Settings/ }).click();
  await page.locator('label').filter({ hasText: 'Fixed' }).locator('span').first().click();
  await page.getByLabel('Significant Figures After Decimal Point').dblclick();
  await page.getByLabel('Significant Figures After Decimal Point').fill('5');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159');

  // undo settings change
  await page.getByRole('button', { name: 'Undo Edit Sheet Settings' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159265358979');

  // redo settings change
  await page.getByRole('button', { name: 'Redo Edit Sheet Settings' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159');
});

test('Test math cell number format settings undo/redo', async () => {
  // first test that automatic simplification is on by default
  await page.setLatex(0, String.raw`pi=`);

  await page.waitForSelector('.status-footer', { state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159265358979');

  // set fixed precision for output
  await page.locator('#number-format-0').click();
  await page.locator('label').filter({ hasText: 'Fixed' }).locator('span').first().click();
  await page.getByLabel('Significant Figures After Decimal Point').dblclick();
  await page.getByLabel('Significant Figures After Decimal Point').fill('5');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159');

  // undo settings change
  await page.getByRole('button', { name: 'Undo Edit Math Cell Number Format Settings' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159265358979');

  // redo settings change
  await page.getByRole('button', { name: 'Redo Edit Math Cell Number Format Settings' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('3.14159');
});

test('Test plot cell log scale and aspect ratio undo/redo', async () => {
  const getPlotState = () => page.locator('#cell-1 .js-plotly-plot').evaluate((el) => ({
    xType: el._fullLayout.xaxis.type,
    yType: el._fullLayout.yaxis.type,
    scaleAnchor: el._fullLayout.yaxis.scaleanchor || false,
    midX: Math.round(el.data[0]?.x?.[1] * 1e6) / 1e6
  }));

  const logXCheckbox = page.locator('#cell-1').getByLabel('log x');
  const logYCheckbox = page.locator('#cell-1').getByLabel('log y');
  const aspectCheckbox = page.locator('#cell-1').getByLabel('1:1 Ratio');

  await page.locator('#cell-0 >> math-field.editable').type('y=10*x');
  await page.locator('#add-plot-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('y(1<=x<=100) with 3 points =');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);

  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: false,
    midX: 50.5
  });

  // 1. Enable log x (midX shifts from linear 50.5 to logarithmic 10)
  await page.locator('#cell-1 >> text=log x').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'linear',
    scaleAnchor: false,
    midX: 10
  });

  // 2. Enable log y
  await page.locator('#cell-1 >> text=log y').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect(logYCheckbox).toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'log',
    scaleAnchor: false,
    midX: 10
  });

  // 3. Enable 1:1 Ratio -> automatically clears both log x and log y
  await page.locator('#cell-1 >> text=1:1 Ratio').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: 'x',
    midX: 50.5
  });

  // 4. Enable log y while 1:1 Ratio is active -> automatically clears 1:1 Ratio
  await page.locator('#cell-1 >> text=log y').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'log',
    scaleAnchor: false,
    midX: 50.5
  });

  // 5. Re-enable 1:1 Ratio (clears log y), then 6. Enable log x (clears 1:1 Ratio)
  await page.locator('#cell-1 >> text=1:1 Ratio').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(aspectCheckbox).toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();

  await page.locator('#cell-1 >> text=log x').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'linear',
    scaleAnchor: false,
    midX: 10
  });

  // 7. Disable log x, then 8-9. Toggle 1:1 Ratio on and off when log scales are off
  await page.locator('#cell-1 >> text=log x').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.locator('#cell-1 >> text=1:1 Ratio').click();
  await expect(aspectCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: 'x',
    midX: 50.5
  });

  await page.locator('#cell-1 >> text=1:1 Ratio').click();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: false,
    midX: 50.5
  });

  // Undo all 9 option changes one-by-one
  await page.getByRole('button', { name: 'Undo Change Plot Aspect Ratio' }).click();
  await expect(aspectCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: 'x',
    midX: 50.5
  });

  await page.getByRole('button', { name: 'Undo Change Plot Aspect Ratio' }).click();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: false,
    midX: 50.5
  });

  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'linear',
    scaleAnchor: false,
    midX: 10
  });

  // Undoing log x restores 1:1 Ratio
  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: 'x',
    midX: 50.5
  });

  // Undoing 1:1 Ratio restores log y
  await page.getByRole('button', { name: 'Undo Change Plot Aspect Ratio' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(aspectCheckbox).not.toBeChecked();
  await expect(logYCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'log',
    scaleAnchor: false,
    midX: 50.5
  });

  // Undoing log y restores 1:1 Ratio
  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: 'x',
    midX: 50.5
  });

  // Undoing 1:1 Ratio restores both log x and log y simultaneously
  await page.getByRole('button', { name: 'Undo Change Plot Aspect Ratio' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(aspectCheckbox).not.toBeChecked();
  await expect(logXCheckbox).toBeChecked();
  await expect(logYCheckbox).toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'log',
    scaleAnchor: false,
    midX: 10
  });

  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'log',
    yType: 'linear',
    scaleAnchor: false,
    midX: 10
  });

  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: false,
    midX: 50.5
  });

  // Redo all 9 option changes and verify key intermediate mutual-exclusion states
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(logXCheckbox).toBeChecked();
  await expect(logYCheckbox).toBeChecked();

  await page.getByRole('button', { name: 'Redo Change Plot Aspect Ratio' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(aspectCheckbox).toBeChecked();
  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();

  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Aspect Ratio' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Aspect Ratio' }).click();
  await expect(aspectCheckbox).toBeChecked();
  await page.getByRole('button', { name: 'Redo Change Plot Aspect Ratio' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await expect(logXCheckbox).not.toBeChecked();
  await expect(logYCheckbox).not.toBeChecked();
  await expect(aspectCheckbox).not.toBeChecked();
  await expect.poll(getPlotState).toEqual({
    xType: 'linear',
    yType: 'linear',
    scaleAnchor: false,
    midX: 50.5
  });
});

test('Test plot cell add button, delete expression, and multi-axis undo/redo', async () => {
  const getMultiPlotState = () => page.locator('#cell-2 .js-plotly-plot').evaluate((el) => ({
    traceNames: el.data.map((d) => d.text),
    firstX0: el.data[0]?.x?.[0],
    firstY0: el.data[0]?.y?.[0],
    y1Type: el._fullLayout.yaxis?.type,
    y2Type: el._fullLayout.yaxis2?.type || null
  }));

  await page.locator('#cell-0 >> math-field.editable').type('y=x');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('z=1[s]*x');
  await page.keyboard.press('Escape');

  await page.locator('#add-plot-cell').click();
  await page.locator('#plot-expression-2-0 math-field.editable').type('y(1[m]<=x<=10[m])=[m]');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);
  await expect(page.locator('#delete-row-2-0')).not.toBeAttached();

  // Add second plot row via the Add Equation button (instead of Enter)
  await page.locator('#add-row-2').click();
  await expect(page.locator('#plot-expression-2-1')).toBeAttached();
  await expect(page.locator('#delete-row-2-0')).toBeVisible();

  await page.locator('#plot-expression-2-1 math-field.editable').type('z(1[m]<=x<=10[m])=');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(2);
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'linear',
    y2Type: 'linear'
  });

  // Enable log y and verify both y-axes switch to log
  await page.locator('#cell-2 >> text=log y').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'log',
    y2Type: 'log'
  });

  // Overwrite first plot expression range and output units
  await page.locator('#plot-expression-2-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#plot-expression-2-0 math-field.editable').type('y(2[m]<=x<=20[m])=[mm]');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 2,
    firstY0: 2000,
    y1Type: 'log',
    y2Type: 'log'
  });

  // Delete row 0 so row 1 ('z') shifts into row 0
  await page.locator('#delete-row-2-0').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);
  await expect(page.locator('#delete-row-2-0')).not.toBeAttached();
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'log',
    y2Type: null
  });

  // Undo row deletion -> restores 'y' at row 0, 'z' at row 1, and dual log y-axes
  await page.getByRole('button', { name: 'Undo Delete Plot Expression' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(2);
  await expect(page.locator('#delete-row-2-0')).toBeVisible();
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 2,
    firstY0: 2000,
    y1Type: 'log',
    y2Type: 'log'
  });

  // Undo overwriting row 0 -> reverts range to 1..10 [m] and output units to [m]
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'log',
    y2Type: 'log'
  });

  // Undo log y -> both y-axes return to linear
  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['y', 'z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'linear',
    y2Type: 'linear'
  });

  // Undo editing row 1 -> empty second row causes syntax error and hides traces
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();
  await page.waitForSelector('button:has-text("This field must contain a function query with an input parameter range using the format y(-10 ≤ x ≤ 10)=")');
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(0);

  // Undo adding row 1 via #add-row-2 -> restores single valid trace
  await page.getByRole('button', { name: 'Undo Add Plot Expression' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#plot-expression-2-1')).not.toBeAttached();
  await expect(page.locator('#delete-row-2-0')).not.toBeAttached();
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);

  // Undo remaining plot and math cell steps back to blank sheet
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();
  await page.waitForSelector('button:has-text("This field must contain a function query with an input parameter range using the format y(-10 ≤ x ≤ 10)=")');
  await page.getByRole('button', { name: 'Undo Insert Plot Cell' }).click();
  await expect(page.locator('#cell-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo everything back to the deleted-row state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Plot Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Add Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();
  await page.getByRole('button', { name: 'Redo Delete Plot Expression' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);
  await expect.poll(getMultiPlotState).toEqual({
    traceNames: ['z'],
    firstX0: 1,
    firstY0: 1,
    y1Type: 'log',
    y2Type: null
  });
});

test('Test plot cell log x non-positive limit warning undo/redo', async () => {
  const negLogWarning = page.locator(
    '#plot-expression-1-0 >> text=Lower and/or upper limit less than or equal to zero'
  );

  await page.locator('#cell-0 >> math-field.editable').type('y=x');
  await page.locator('#add-plot-cell').click();
  await page.locator('#plot-expression-1-0 math-field.editable').type('y(0<=x<=100)=');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#cell-1 svg.error')).not.toBeVisible();

  // Enabling log x with lower limit 0 triggers negLogLimit warning
  await page.locator('#cell-1 >> text=log x').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(negLogWarning).toBeAttached();
  await expect(page.locator('#cell-1 svg.error')).toBeVisible();

  // Updating lower limit to 1 clears the warning while keeping log x active
  await page.locator('#plot-expression-1-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#plot-expression-1-0 math-field.editable').type('y(1<=x<=100)=');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#cell-1 svg.error')).not.toBeVisible();

  // Undo expression edit -> lower limit returns to 0 and warning reappears
  await page.getByRole('button', { name: 'Undo Edit Plot Expression' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(negLogWarning).toBeAttached();
  await expect(page.locator('#cell-1 svg.error')).toBeVisible();

  // Undo log x -> warning clears on linear scale
  await page.getByRole('button', { name: 'Undo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#cell-1 svg.error')).not.toBeVisible();

  // Redo log x -> warning reappears
  await page.getByRole('button', { name: 'Redo Change Plot Log Scale' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(negLogWarning).toBeAttached();

  // Redo expression edit -> warning clears again
  await page.getByRole('button', { name: 'Redo Edit Plot Expression' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#cell-1 svg.error')).not.toBeVisible();
});

test('Test math cell auto-convert to plot cell undo/redo', async () => {
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  await page.locator('#cell-0 >> math-field.editable').type('y=x');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');

  await expect(page.locator('#cell-1 >> math-field.editable')).toBeVisible();
  await expect(page.locator('#plot-expression-1-0')).not.toBeAttached();

  // Typing a range query auto-converts cell 1 from a math cell into a plot cell
  await page.locator('#cell-1 >> math-field.editable').type('y(0<=x<=10)=');

  await expect(page.locator('#plot-expression-1-0')).toBeVisible();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);

  // Undo conversion: cell 1 reverts to a blank math cell
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#plot-expression-1-0')).not.toBeAttached();
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(0);
  await expect(page.locator('#cell-1 >> math-field.editable')).toBeVisible();

  // Undo remaining steps to confirm conversion only added one undo entry
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await expect(page.locator('#cell-1')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo everything back to the rendered plot cell
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  await expect(page.locator('#plot-expression-1-0')).toBeVisible();
  await expect(page.locator('g.trace.scatter:visible')).toHaveCount(1);
});

test('Test selector table parameter names and column units undo/redo', async () => {
  await page.locator('#cell-0 >> math-field.editable').type('VarA=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('VarB=');

  await page.locator('#add-table-cell').click();

  await page.locator('#grid-cell-2-0-0 math-field.editable').type('1000');
  await page.locator('#grid-cell-2-0-1 math-field.editable').type('3');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  // Before renaming table parameters, VarA and VarB remain unassigned
  expect(await page.textContent('#result-value-0')).toBe('VarA');
  expect(await page.textContent('#result-value-1')).toBe('VarB');

  // Rename parameter columns from Var1/Var2 to VarA/VarB
  await page.locator('#parameter-name-2-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#parameter-name-2-0 math-field.editable').type('VarA');
  await page.locator('#parameter-name-2-1 math-field.editable').click({ clickCount: 3 });
  await page.locator('#parameter-name-2-1 math-field.editable').type('VarB');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  expect(await page.textContent('#result-value-0')).toBe('1000');
  expect(await page.textContent('#result-units-0')).toBe('');
  expect(await page.textContent('#result-value-1')).toBe('3');
  expect(await page.textContent('#result-units-1')).toBe('');

  // Add column units ([mm] and [km]) and verify conversion to SI base units (m)
  await page.locator('#parameter-units-2-0 math-field.editable').type('[mm]');
  await page.locator('#parameter-units-2-1 math-field.editable').type('[km]');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  expect(await page.textContent('#result-value-0')).toBe('1');
  expect(await page.textContent('#result-units-0')).toBe('m');
  expect(await page.textContent('#result-value-1')).toBe('3000');
  expect(await page.textContent('#result-units-1')).toBe('m');

  // Undo both column unit edits
  await page.getByRole('button', { name: 'Undo Edit Selector Table Column Units' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('1');
  expect(await page.textContent('#result-units-0')).toBe('m');
  expect(await page.textContent('#result-value-1')).toBe('3');
  expect(await page.textContent('#result-units-1')).toBe('');

  await page.getByRole('button', { name: 'Undo Edit Selector Table Column Units' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('1000');
  expect(await page.textContent('#result-units-0')).toBe('');
  expect(await page.textContent('#result-value-1')).toBe('3');
  expect(await page.textContent('#result-units-1')).toBe('');

  // Undo both parameter name edits
  await page.getByRole('button', { name: 'Undo Edit Selector Table Parameter Name' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('1000');
  expect(await page.textContent('#result-value-1')).toBe('VarB');

  await page.getByRole('button', { name: 'Undo Edit Selector Table Parameter Name' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('VarA');
  expect(await page.textContent('#result-value-1')).toBe('VarB');

  // Redo parameter name and column unit edits
  await page.getByRole('button', { name: 'Redo Edit Selector Table Parameter Name' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Parameter Name' }).click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('1000');
  expect(await page.textContent('#result-value-1')).toBe('3');

  await page.getByRole('button', { name: 'Redo Edit Selector Table Column Units' }).click();
  await page.getByRole('button', { name: 'Redo Edit Selector Table Column Units' }).click();
  await expect(page.locator('#redo')).toBeDisabled();

  await page.waitForSelector('text=Updating...', {state: 'detached'});
  expect(await page.textContent('#result-value-0')).toBe('1');
  expect(await page.textContent('#result-units-0')).toBe('m');
  expect(await page.textContent('#result-value-1')).toBe('3000');
  expect(await page.textContent('#result-units-1')).toBe('m');
});

test('Test piecewise cell undo/redo', async () => {
  const expectResults = async (r0, r1, r2) => {
    await page.waitForSelector('text=Updating...', { state: 'detached' });
    await expect(page.locator('#result-value-0')).toHaveText(r0);
    await expect(page.locator('#result-value-1')).toHaveText(r1);
    await expect(page.locator('#result-value-2')).toHaveText(r2);
  };

  const getResult0 = () =>
    page.locator('#result-value-0').evaluateAll((els) => els[0]?.textContent ?? null);

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Set up 3 query points to test overlapping conditions and 'otherwise' fallback
  await page.locator('#cell-0 >> math-field.editable').type('y(x=2)=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('y(x=7)=');
  await page.locator('#cell-1 >> math-field.editable').press('Enter');
  await page.locator('#cell-2 >> math-field.editable').type('y(x=15)=');

  await page.locator('#add-piecewise-cell').click();
  await expect(page.locator('#delete-row-3-0')).not.toBeAttached();

  // Populate initial 2-row piecewise cell with parameter 'z' first
  await page.locator('#piecewise-parameter-3 math-field.editable').type('z');
  await page.locator('#piecewise-expression-3-0 math-field.editable').type('10');
  await page.locator('#piecewise-condition-3-0 math-field.editable').type('x<5');
  await page.locator('#piecewise-expression-3-1 math-field.editable').type('30');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect.poll(getResult0).not.toBe('10');

  // Rename parameter 'z' -> 'y': x=2 matches row 0 (10); x=7 and x=15 use 'otherwise' (30)
  await page.locator('#piecewise-parameter-3 math-field.editable').click({ clickCount: 3 });
  await page.locator('#piecewise-parameter-3 math-field.editable').type('y');
  await page.keyboard.press('Escape');

  await expectResults('10', '30', '30');

  // Add row 1 via button (#add-row-3), populate overlapping condition (x<10),
  // then press Enter to also exercise adding row 2 via keyboard
  await page.locator('#add-row-3').click();
  await expect(page.locator('#delete-row-3-0')).toBeVisible();

  await page.locator('#piecewise-expression-3-1 math-field.editable').type('20');
  await page.locator('#piecewise-condition-3-1 math-field.editable').type('x<10');
  await page.locator('#piecewise-condition-3-1 math-field.editable').press('Enter');

  await expect(page.locator('#piecewise-condition-3-2 math-field.editable')).toBeAttached();
  await page.locator('#piecewise-expression-3-2 math-field.editable').type('25');
  await page.locator('#piecewise-condition-3-2 math-field.editable').type('x<20');
  
  await page.keyboard.press('Escape');

  // x=2 satisfies x<5, x<10, and x<20 -> first true (10) wins; x=7 -> 20; x=15 -> 25
  await expectResults('10', '20', '25');

  // Overwrite 'otherwise' expression (30 -> 40) and row 2 condition (x<20 -> x<12)
  // so x=15 falls through to the updated 'otherwise' value (40)
  await page.locator('#piecewise-expression-3-3 math-field.editable').click({ clickCount: 3 });
  await page.locator('#piecewise-expression-3-3 math-field.editable').type('40');
  await page.locator('#piecewise-condition-3-2 math-field.editable').click({ clickCount: 3 });
  await page.locator('#piecewise-condition-3-2 math-field.editable').type('x<12');
  await page.keyboard.press('Escape');

  await expectResults('10', '20', '40');

  // Delete row 0 (10 if x<5): x=2 now falls into the new first condition (20 if x<10)
  await page.locator('#delete-row-3-0').click();
  await expectResults('20', '20', '40');

  // Delete new row 0 (20 if x<10): leaves 2 rows (25 if x<12, 40 otherwise) and hides delete buttons
  await page.locator('#delete-row-3-0').click();
  await expect(page.locator('#delete-row-3-0')).not.toBeAttached();
  await expectResults('25', '25', '40');

  // Undo all edits step-by-step
  await page.getByRole('button', { name: 'Undo Delete Piecewise Cell Row' }).click();
  await expect(page.locator('#delete-row-3-0')).toBeVisible();
  await expectResults('20', '20', '40');

  await page.getByRole('button', { name: 'Undo Delete Piecewise Cell Row' }).click();
  await expectResults('10', '20', '40');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Condition' }).click();
  await expectResults('10', '20', '25');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Expression' }).click();
  await expectResults('10', '20', '25');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Condition' }).click();
  await expect(page.locator('#piecewise-condition-3-2 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Expression' }).click();
  await expect(page.locator('#piecewise-expression-3-2 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Add Piecewise Cell Row' }).click();
  await expectResults('10', '20', '30');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Condition' }).click();
  await expect(page.locator('#piecewise-condition-3-1 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Expression' }).click();
  await expect(page.locator('#piecewise-expression-3-1 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Add Piecewise Cell Row' }).click();
  await expect(page.locator('#delete-row-3-0')).not.toBeAttached();
  await expectResults('10', '30', '30');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Parameter' }).click();
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect.poll(getResult0).not.toBe('10');

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Expression' }).click();
  await expect(page.locator('#piecewise-expression-3-1 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Condition' }).click();
  await expect(page.locator('#piecewise-condition-3-0 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Undo Edit Piecewise Cell Parameter' }).click();

  await page.getByRole('button', { name: 'Undo Insert Piecewise Expression Cell' }).click();
  await expect(page.locator('#cell-3')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo all edits back to the final state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Piecewise Expression Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Parameter' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Condition' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Parameter' }).click();
  await page.getByRole('button', { name: 'Redo Add Piecewise Cell Row' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Condition' }).click();
  await page.getByRole('button', { name: 'Redo Add Piecewise Cell Row' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Condition' }).click();

  await expectResults('10', '20', '25');

  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Piecewise Cell Condition' }).click();
  await page.getByRole('button', { name: 'Redo Delete Piecewise Cell Row' }).click();
  await page.getByRole('button', { name: 'Redo Delete Piecewise Cell Row' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#delete-row-3-0')).not.toBeAttached();
  await expectResults('25', '25', '40');
});

test('Test data table entries, rows, columns, labels, and calculated column undo/redo', async () => {
  await page.locator('#cell-0 >> math-field.editable').type('X=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('Y=');
  await page.keyboard.press('Escape');

  await page.locator('#add-data-table-cell').click();

  // Populate 2 rows of first column
  await page.locator('#data-table-input-2-0-0').type('2');
  await page.keyboard.press('Tab');
  await page.locator('#data-table-input-2-1-0').click();
  await page.locator('#data-table-input-2-1-0').type('5');
  await page.keyboard.press('Tab');

  // Rename Col 0 to X with [m] units, and make Col 1 a calculated column in [mm]
  await page.locator('#parameter-name-2-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#parameter-name-2-0 math-field.editable').type('X');
  await page.keyboard.press('Escape');

  await page.locator('#parameter-units-2-0 math-field.editable').type('[m]');
  await page.keyboard.press('Escape');

  await page.locator('#parameter-name-2-1 math-field.editable').click({ clickCount: 3 });
  await page.locator('#parameter-name-2-1 math-field.editable').type('Y=2*X=[mm]');
  await page.keyboard.press('Escape');

  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 5\left\lbrack m\right\rbrack  \end{bmatrix}`
  );
  await expect(page.locator('#result-value-1')).toHaveText(
    String.raw`\begin{bmatrix} 4\left\lbrack m\right\rbrack  \\ 10\left\lbrack m\right\rbrack  \end{bmatrix}`
  );
  await expect(page.locator('#grid-cell-2-0-1')).toHaveText('4000');
  await expect(page.locator('#grid-cell-2-1-1')).toHaveText('10000');

  // Add and delete a column
  await page.locator('#add-col-2').click();
  await expect(page.locator('#parameter-name-2-2')).toBeVisible();
  await page.locator('#delete-col-2-2').click();
  await expect(page.locator('#parameter-name-2-2')).not.toBeAttached();

  // Add two rows, populate only the first new row, delete trailing blank row, then delete row 0
  await page.locator('#add-row-2').click();
  await page.locator('#add-row-2').click();
  await page.locator('#data-table-input-2-2-0').click();
  await page.locator('#data-table-input-2-2-0').type('8');
  await page.keyboard.press('Tab');

  await expect(page.locator('#grid-cell-2-2-1')).toHaveText('16000');
  await expect(page.locator('#data-table-input-2-3-0')).toBeAttached();

  await page.locator('#delete-blank-rows-2').click();
  await expect(page.locator('#data-table-input-2-3-0')).not.toBeAttached();

  await page.locator('#delete-row-2-0').click();
  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`
  );
  await expect(page.locator('#grid-cell-2-0-1')).toHaveText('10000');

  // Show row labels, edit header and row 0 label, then hide row labels
  await page.locator('#show-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Row Labels');

  await page.locator('#descriptions-header-input-2').fill('Trial');
  await page.keyboard.press('Tab');

  await page.locator('#descriptions-input-2-0').fill('Run 1');
  await page.keyboard.press('Tab');

  await page.locator('#hide-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();

  // Undo step-by-step
  await page.getByRole('button', { name: 'Undo Hide Data Table Row Labels' }).click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Trial');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Run 1');

  await page.getByRole('button', { name: 'Undo Edit Data Table Row Label' }).click();
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('');

  await page.getByRole('button', { name: 'Undo Edit Data Table Row Labels Header' }).click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Row Labels');

  await page.getByRole('button', { name: 'Undo Show Data Table Row Labels' }).click();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Delete Data Table Row' }).click();
  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 5\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`
  );

  await page.getByRole('button', { name: 'Undo Delete Data Table Empty Rows' }).click();
  await expect(page.locator('#data-table-input-2-3-0')).toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Data Table Entry' }).click();
  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 5\left\lbrack m\right\rbrack  \end{bmatrix}`
  );

  await page.getByRole('button', { name: 'Undo Add Data Table Row' }).click();
  await expect(page.locator('#data-table-input-2-3-0')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Add Data Table Row' }).click();
  await expect(page.locator('#data-table-input-2-2-0')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Delete Data Table Column' }).click();
  await expect(page.locator('#parameter-name-2-2')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Add Data Table Column' }).click();
  await expect(page.locator('#parameter-name-2-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Data Table Column Expression' }).click();
  await expect(page.locator('#result-value-1')).toHaveText('Y');

  await page.getByRole('button', { name: 'Undo Edit Data Table Column Units' }).click();
  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 2 \\ 5 \end{bmatrix}`
  );

  await page.getByRole('button', { name: 'Undo Edit Data Table Column Expression' }).click();
  await expect(page.locator('#result-value-0')).toHaveText('X');

  await page.getByRole('button', { name: 'Undo Edit Data Table Entry' }).click();
  await expect(page.locator('#data-table-input-2-1-0')).toHaveText('');

  await page.getByRole('button', { name: 'Undo Edit Data Table Entry' }).click();
  await expect(page.locator('#data-table-input-2-0-0')).toHaveText('');

  await page.getByRole('button', { name: 'Undo Insert Data Table Cell' }).click();
  await expect(page.locator('#cell-2')).not.toBeAttached();

  // Redo all data table edits back to final state
  await page.getByRole('button', { name: 'Redo Insert Data Table Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Column Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Column Units' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Column Expression' }).click();
  await page.getByRole('button', { name: 'Redo Add Data Table Column' }).click();
  await page.getByRole('button', { name: 'Redo Delete Data Table Column' }).click();
  await page.getByRole('button', { name: 'Redo Add Data Table Row' }).click();
  await page.getByRole('button', { name: 'Redo Add Data Table Row' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Entry' }).click();
  await page.getByRole('button', { name: 'Redo Delete Data Table Empty Rows' }).click();
  await page.getByRole('button', { name: 'Redo Delete Data Table Row' }).click();
  await page.getByRole('button', { name: 'Redo Show Data Table Row Labels' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Row Labels Header' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Row Label' }).click();
  await page.getByRole('button', { name: 'Redo Hide Data Table Row Labels' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();
  await expect(page.locator('#result-value-0')).toHaveText(
    String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`
  );
  await expect(page.locator('#grid-cell-2-0-1')).toHaveText('10000');
});

test('Test data table interpolation and polyfit undo/redo', async () => {
  const pollNumericResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  // Cell 0: 1D interp query, Cell 1: 2D interp query, Cell 2: 1D polyfit query
  await page.locator('#cell-0 >> math-field.editable').type('FnA(1.5)=');
  await page.locator('#add-math-cell').click();

  await page.locator('#cell-1 >> math-field.editable').type('FnB(2.5,7.5)=');
  await page.locator('#add-math-cell').click();

  await page.locator('#cell-2 >> math-field.editable').type('FnC(2)=');
  await page.keyboard.press('Escape');

  await page.locator('#add-data-table-cell').click();
  await page.locator('#add-col-3').click();
  await page.locator('#add-row-3').click();
  await page.locator('#add-row-3').click();

  // 4 convex points satisfying Col2 = Col1^2 and Col3 = Col1 + Col2:
  // (1, 1, 2), (2, 4, 6), (3, 9, 12), (4, 16, 20)
  const rows = [
    ['1', '1', '2'],
    ['2', '4', '6'],
    ['3', '9', '12'],
    ['4', '16', '20']
  ];
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < rows[i].length; j++) {
      await page.locator(`#data-table-input-3-${i}-${j}`).click();
      await page.locator(`#data-table-input-3-${i}-${j}`).type(rows[i][j]);
    }
  }
  await page.keyboard.press('Tab');
  await page.waitForSelector('div.status-footer', { state: 'detached' });

  // 1. Add 1D Interpolation and 2. Rename Interp1 -> FnA (Col1 -> Col2 at 1.5 = 2.5)
  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.locator('#interpolation-name-3-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#interpolation-name-3-0 math-field.editable').type('FnA');
  await page.keyboard.press('Escape');

  await pollNumericResult(0).toBeCloseTo(2.5, precision);

  // 3. Switch FnA output to Col3 (Col1 -> Col3 at 1.5 = 4)
  await page.locator('#output-radio-3-0-2').click();
  await pollNumericResult(0).toBeCloseTo(4, precision);

  // 4. Add second Interpolation, 5. Change Inputs to 2 first (auto-selects (Col1, Col2) -> Col3),
  // and 6. Rename Interp2 -> FnB so FnB(2.5, 7.5) never sees a 1-input definition
  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  const def1Inputs = page.locator('#interpolation-name-3-1').getByLabel('Inputs:');
  await def1Inputs.fill('2');
  await def1Inputs.press('Tab');

  await page.locator('#interpolation-name-3-1 math-field.editable').click({ clickCount: 3 });
  await page.locator('#interpolation-name-3-1 math-field.editable').type('FnB');
  await page.keyboard.press('Escape');

  await pollNumericResult(1).toBeCloseTo(10, precision);

  // 7. Add Polyfit and 8. Rename Polyfit1 -> FnC (Order 1 linear fit 5x - 5 at x=2 is 5)
  await page.getByRole('button', { name: 'Add Polyfit' }).click();
  await page.locator('#interpolation-name-3-2 math-field.editable').click({ clickCount: 3 });
  await page.locator('#interpolation-name-3-2 math-field.editable').type('FnC');
  await page.keyboard.press('Escape');

  await pollNumericResult(2).toBeCloseTo(5, precision);

  // 9. Change Polyfit Order from 1 to 2 (exact quadratic fit x^2 at x=2 is 4)
  const def2Order = page.locator('#interpolation-name-3-2').getByLabel('Order:');
  await def2Order.fill('2');
  await def2Order.press('Tab');
  await pollNumericResult(2).toBeCloseTo(4, precision);

  // 10. Delete Polyfit (FnC) and 11. Delete 2D Interpolation (FnB)
  await page.locator('#delete-interpolation-row-3-2').click();
  await expect(page.locator('#interpolation-name-3-2')).not.toBeAttached();

  await page.locator('#delete-interpolation-row-3-1').click();
  await expect(page.locator('#interpolation-name-3-1')).not.toBeAttached();

  // 12. Delete Col3 -> FnA automatically falls back from Col3 to Col2 (FnA(1.5) = 2.5)
  await page.locator('#delete-col-3-2').click();
  await pollNumericResult(0).toBeCloseTo(2.5, precision);

  // Undo all 12 operations step-by-step
  await page.getByRole('button', { name: 'Undo Delete Data Table Column' }).click();
  await pollNumericResult(0).toBeCloseTo(4, precision);

  await page.getByRole('button', { name: 'Undo Delete Data Table Function Polyfit/Interpolation' }).click();
  await expect(page.locator('#interpolation-name-3-1')).toBeVisible();
  await pollNumericResult(1).toBeCloseTo(10, precision);

  await page.getByRole('button', { name: 'Undo Delete Data Table Function Polyfit/Interpolation' }).click();
  await expect(page.locator('#interpolation-name-3-2')).toBeVisible();
  await pollNumericResult(2).toBeCloseTo(4, precision);

  await page.getByRole('button', { name: 'Undo Change Data Table Polynomial Fit Order' }).click();
  await pollNumericResult(2).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Undo Edit Data Table Polyfit Function Name' }).click();
  await expect(page.locator('#result-value-2')).toContainText('FnC');

  await page.getByRole('button', { name: 'Undo Add Data Table Polyfit Function' }).click();
  await expect(page.locator('#interpolation-name-3-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Data Table Interpolation Function Name' }).click();
  await expect(page.locator('#result-value-1')).toContainText('FnB');

  await page.getByRole('button', { name: 'Undo Change Data Table Polyfit/Interpolation Number of Inputs' }).click();
  await expect(def1Inputs).toHaveValue('1');

  await page.getByRole('button', { name: 'Undo Add Data Table Interpolation Function' }).click();
  await expect(page.locator('#interpolation-name-3-1')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Change Data Table Polyfit/Interpolation Input/Output' }).click();
  await pollNumericResult(0).toBeCloseTo(2.5, precision);

  await page.getByRole('button', { name: 'Undo Edit Data Table Interpolation Function Name' }).click();
  await expect(page.locator('#result-value-0')).toContainText('FnA');

  await page.getByRole('button', { name: 'Undo Add Data Table Interpolation Function' }).click();
  await expect(page.locator('#interpolation-name-3-0')).not.toBeAttached();

  // Redo all 12 operations
  await page.getByRole('button', { name: 'Redo Add Data Table Interpolation Function' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Interpolation Function Name' }).click();
  await pollNumericResult(0).toBeCloseTo(2.5, precision);

  await page.getByRole('button', { name: 'Redo Change Data Table Polyfit/Interpolation Input/Output' }).click();
  await pollNumericResult(0).toBeCloseTo(4, precision);

  await page.getByRole('button', { name: 'Redo Add Data Table Interpolation Function' }).click();
  await page.getByRole('button', { name: 'Redo Change Data Table Polyfit/Interpolation Number of Inputs' }).click();
  await expect(def1Inputs).toHaveValue('2');

  await page.getByRole('button', { name: 'Redo Edit Data Table Interpolation Function Name' }).click();
  await pollNumericResult(1).toBeCloseTo(10, precision);

  await page.getByRole('button', { name: 'Redo Add Data Table Polyfit Function' }).click();
  await page.getByRole('button', { name: 'Redo Edit Data Table Polyfit Function Name' }).click();
  await pollNumericResult(2).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Redo Change Data Table Polynomial Fit Order' }).click();
  await pollNumericResult(2).toBeCloseTo(4, precision);

  await page.getByRole('button', { name: 'Redo Delete Data Table Function Polyfit/Interpolation' }).click();
  await expect(page.locator('#interpolation-name-3-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Redo Delete Data Table Function Polyfit/Interpolation' }).click();
  await expect(page.locator('#interpolation-name-3-1')).not.toBeAttached();

  await page.getByRole('button', { name: 'Redo Delete Data Table Column' }).click();
  await expect(page.locator('#redo')).toBeDisabled();
  await pollNumericResult(0).toBeCloseTo(2.5, precision);
});

test('Test data table spreadsheet import and selector table conversion undo/redo', async () => {
  const distVectorLatex = String.raw`\begin{bmatrix} 1\left\lbrack m\right\rbrack  \\ 2\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \end{bmatrix}`;

  await page.locator('#cell-0 >> math-field.editable').type('Dist=');
  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('Time=');
  await page.keyboard.press('Escape');

  await page.locator('#add-data-table-cell').click();

  // 1. Import spreadsheet into Data Table
  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/data_table_to_selector_table.ods');
  });
  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();
  await page.waitForSelector('text=Importing spreadsheet from file', { state: 'detached' });
  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText(distVectorLatex);

  // 2. Convert Data Table to Selector Table
  await page.getByRole('button', { name: 'Convert to Selector Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#row-label-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText('1');
  await expect(page.locator('#result-units-0')).toHaveText('m');
  await expect(page.locator('#result-value-1')).toHaveText('5');

  // 3. Click inline Undo button inside Selector Table banner ('Restore Data Table')
  await page.locator('#cell-2 >> button >> text=Undo').click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText(distVectorLatex);

  // Global Undo through Restore -> Convert -> Import
  await page.getByRole('button', { name: 'Undo Restore Data Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#row-label-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText('1');

  await page.getByRole('button', { name: 'Undo Convert Data Table to Selector Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText(distVectorLatex);

  await page.getByRole('button', { name: 'Undo Import Spreadsheet to Data Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#descriptions-input-2-0')).not.toBeAttached();
  await expect(page.locator('#result-value-0')).toHaveText('Dist');
  await expect(page.locator('#result-value-1')).toHaveText('Time');

  // Global Redo through Import -> Convert -> Restore
  await page.getByRole('button', { name: 'Redo Import Spreadsheet to Data Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText(distVectorLatex);

  await page.getByRole('button', { name: 'Redo Convert Data Table to Selector Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#row-label-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText('1');

  await page.getByRole('button', { name: 'Redo Restore Data Table' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });
  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#result-value-0')).toHaveText(distVectorLatex);
});

test('Test data table column number format settings undo/redo', async () => {
  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({ clickCount: 3 });
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=pi*range(3)');
  await page.keyboard.press('Escape');

  await page.locator('#parameter-name-1-1 >> math-field').click({ clickCount: 3 });
  await page.locator('#parameter-name-1-1 >> math-field').type('Col2=1e-3*pi*range(3)');
  await page.keyboard.press('Escape');

  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#grid-cell-1-2-0')).toHaveText('9.42477796076938');
  await expect(page.locator('#grid-cell-1-2-1')).toHaveText('0.00942477796076938');
  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();

  // Target column 1 directly via the per-column ID
  await page.locator('#number-format-1-1').click();
  await page.getByLabel('Significant Figures').dblclick();
  await page.getByLabel('Significant Figures').fill('4');
  await page.getByLabel('Negative Exponent Threshold').dblclick();
  await page.getByLabel('Negative Exponent Threshold').fill('-2');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();
  await expect(page.locator('#grid-cell-1-2-0')).toHaveText('9.42477796076938');
  await expect(page.locator('#grid-cell-1-2-1')).toHaveText('9.425e-3');

  await page.getByRole('button', { name: 'Undo Edit Column Number Format Settings' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();
  await expect(page.locator('#grid-cell-1-2-1')).toHaveText('0.00942477796076938');

  await page.getByRole('button', { name: 'Redo Edit Column Number Format Settings' }).click();
  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();
  await expect(page.locator('#grid-cell-1-2-1')).toHaveText('9.425e-3');
});

test('Test system solve cell undo/redo', async () => {
  const pollFloatResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Set up two query math cells for x and y
  await page.locator('#cell-0 >> math-field.editable').type('x=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');
  await page.locator('#cell-1 >> math-field.editable').type('y=');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#result-value-0')).toHaveText('x');
  await expect(page.locator('#result-value-1')).toHaveText('y');

  // Insert System Solve Cell and solve 1-equation system
  await page.locator('#add-system-cell').click();
  await expect(page.locator('#delete-row-2-0')).not.toBeAttached();

  await page.locator('#system-expression-2-0 math-field.editable').type('x=5[m]');
  await page.keyboard.press('Escape');

  await page.locator('#system-parameterlist-2 math-field.editable').type('x');
  await page.keyboard.press('Escape');

  await pollFloatResult(0).toBeCloseTo(5, precision);
  await expect(page.locator('#result-units-0')).toHaveText('m');
  await expect(page.locator('#result-value-1')).toHaveText('y');

  // Add row 1 via Enter key and solve 2x2 system (x = 5[m], y = 5[m])
  await page.locator('#system-expression-2-0 math-field.editable').click();
  await page.locator('#system-expression-2-0 math-field.editable').press('Enter');
  await expect(page.locator('#delete-row-2-0')).toBeVisible();

  await page.locator('#system-expression-2-1 math-field.editable').type('x+y=10[m]');
  await page.keyboard.press('Escape');

  await page.locator('#system-parameterlist-2 math-field.editable').click({ clickCount: 3 });
  await page.locator('#system-parameterlist-2 math-field.editable').type('x,y');
  await page.keyboard.press('Escape');

  await pollFloatResult(0).toBeCloseTo(5, precision);
  await pollFloatResult(1).toBeCloseTo(5, precision);

  // Add row 2 via #add-row-2 button to make an inconsistent 3-equation system
  await page.locator('#add-row-2').click();
  await page.locator('#system-expression-2-2 math-field.editable').type('x-y=4[m]');
  await page.keyboard.press('Escape');

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#cell-2 div.error')).toBeVisible();
  await expect(page.locator('#result-value-0')).toHaveText('x');
  await expect(page.locator('#result-value-1')).toHaveText('y');

  // Delete row 0 (x=5[m]) so rows 1 & 2 shift up and solve to x = 7[m], y = 3[m]
  await page.locator('#delete-row-2-0').click();

  await expect(page.locator('#cell-2 div.error')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(7, precision);
  await expect(page.locator('#result-units-0')).toHaveText('m');
  await pollFloatResult(1).toBeCloseTo(3, precision);
  await expect(page.locator('#result-units-1')).toHaveText('m');

  // Undo all edits step-by-step back to a clean sheet
  await page.getByRole('button', { name: 'Undo Delete System Solve Cell Expression' }).click();
  await expect(page.locator('#cell-2 div.error')).toBeVisible();
  await expect(page.locator('#result-value-0')).toHaveText('x');

  await page.getByRole('button', { name: 'Undo Edit System Solve Expression' }).click();
  await expect(page.locator('#system-expression-2-2 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Add System Solve Cell Expression' }).click();
  await expect(page.locator('#system-expression-2-2')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(5, precision);
  await pollFloatResult(1).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Undo Edit System Solve Cell Variable List' }).click();
  await expect(page.locator('#cell-2 div.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Edit System Solve Expression' }).click();
  await expect(page.locator('#system-expression-2-1 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Add System Solve Cell Expression' }).click();
  await expect(page.locator('#system-expression-2-1')).not.toBeAttached();
  await expect(page.locator('#delete-row-2-0')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Undo Edit System Solve Cell Variable List' }).click();
  await expect(page.locator('#system-parameterlist-2 svg.error')).toBeVisible();
  await expect(page.locator('#result-value-0')).not.toBeVisible();;

  await page.getByRole('button', { name: 'Undo Edit System Solve Expression' }).click();
  await expect(page.locator('#system-expression-2-0 svg.error')).toBeVisible();

  await page.getByRole('button', { name: 'Undo Insert System Solve Cell' }).click();
  await expect(page.locator('#cell-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo all edits back to final solved state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert System Solve Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit System Solve Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit System Solve Cell Variable List' }).click();
  await pollFloatResult(0).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Redo Add System Solve Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit System Solve Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit System Solve Cell Variable List' }).click();
  await pollFloatResult(0).toBeCloseTo(5, precision);
  await pollFloatResult(1).toBeCloseTo(5, precision);

  await page.getByRole('button', { name: 'Redo Add System Solve Cell Expression' }).click();
  await page.getByRole('button', { name: 'Redo Edit System Solve Expression' }).click();
  await page.getByRole('button', { name: 'Redo Delete System Solve Cell Expression' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await pollFloatResult(0).toBeCloseTo(7, precision);
  await pollFloatResult(1).toBeCloseTo(3, precision);
});

test('Test system solve selected solution and clamping undo/redo', async () => {
  const pollFloatResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  await page.locator('#cell-0 >> math-field.editable').type('x=');
  await page.keyboard.press('Escape');

  await page.locator('#add-system-cell').click();

  // 3-root system: solutions are 1[m], 2[m], 3[m]
  await page.locator('#system-expression-1-0 math-field.editable').type('(x-1[m])*(x-2[m])*(x-3[m])=0');
  await page.keyboard.press('Escape');

  await page.locator('#system-parameterlist-1 math-field.editable').type('x');
  await page.keyboard.press('Escape');

  await pollFloatResult(0).toBeCloseTo(1, precision);
  await expect(page.locator('#solution-radio-1-0')).toBeChecked();
  await expect(page.locator('#solution-radio-1-2')).not.toBeChecked();

  // 1. Select 3rd solution (index 2 -> x = 3[m])
  await page.locator('#solution-radio-1-2').click();
  await expect(page.locator('#solution-radio-1-2')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(3, precision);

  // 2. Replace with 2-root system (4[m], 8[m]) -> activeSolution clamps index 2 to 0 (4[m])
  await page.locator('#system-expression-1-0 math-field.editable').click({ clickCount: 3 });
  await page.locator('#system-expression-1-0 math-field.editable').type('(x-4[m])*(x-8[m])=0[m^2');
  await page.keyboard.press('Escape');

  await expect(page.locator('#solution-radio-1-2')).not.toBeAttached();
  await expect(page.locator('#solution-radio-1-0')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(4, precision);

  // 3. Select 2nd solution (index 1 -> x = 8[m])
  await page.locator('#solution-radio-1-1').click();
  await expect(page.locator('#solution-radio-1-1')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(8, precision);

  // 4. Switch variable list to numerical solve near first root -> activeSolution clamps to 0 (4[m])
  await page.locator('#system-parameterlist-1 math-field.editable').click({ clickCount: 3 });
  await page.locator('#system-parameterlist-1 math-field.editable').type('x~3.5[m]');
  await page.keyboard.press('Escape');

  await expect(page.locator('#solution-radio-1-0')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(4, precision);

  // Undo 4: back to symbolic 'x' -> restores selectedSolution 1 (x = 8[m])
  await page.getByRole('button', { name: 'Undo Edit System Solve Cell Variable List' }).click();
  await expect(page.locator('#solution-radio-1-1')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(8, precision);

  // Undo 3: selectedSolution reverts 1 -> 2, which clamps to 0 on the 2-root system (x = 4[m])
  await page.getByRole('button', { name: 'Undo Change System Solve Cell Selected Solution' }).click();
  await expect(page.locator('#solution-radio-1-0')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(4, precision);

  // Undo 2: equation reverts to 3-root system -> un-clamps preserved selectedSolution 2 (x = 3[m])
  await page.getByRole('button', { name: 'Undo Edit System Solve Expression' }).click();
  await expect(page.locator('#solution-radio-1-2')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(3, precision);

  // Undo 1: selectedSolution reverts 2 -> 0 (x = 1[m])
  await page.getByRole('button', { name: 'Undo Change System Solve Cell Selected Solution' }).click();
  await expect(page.locator('#solution-radio-1-0')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(1, precision);

  // Redo 1..4
  await page.getByRole('button', { name: 'Redo Change System Solve Cell Selected Solution' }).click();
  await expect(page.locator('#solution-radio-1-2')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(3, precision);

  await page.getByRole('button', { name: 'Redo Edit System Solve Expression' }).click();
  await expect(page.locator('#solution-radio-1-0')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(4, precision);

  await page.getByRole('button', { name: 'Redo Change System Solve Cell Selected Solution' }).click();
  await expect(page.locator('#solution-radio-1-1')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(8, precision);

  await page.getByRole('button', { name: 'Redo Edit System Solve Cell Variable List' }).click();
  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#solution-radio-1-0')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(4, precision);
});

test('Test code cell undo/redo', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey')) === 'metaKey' ? 'Meta' : 'Control';

  const pollFloatResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Cell 0 tests numeric/unit evaluation; Cell 1 tests symbolic evaluation for SymPy mode
  await page.locator('#cell-0 >> math-field.editable').type('MyFunc(4[km])=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('MyFunc(a)=');
  await page.keyboard.press('Escape');

  // 1. Insert Code Cell and wait for async CodeEditor import to mount
  await page.locator('#add-code-cell').click();
  const cmContent = page.locator('#cell-2 div.cm-content');
  const funcDefField = page.locator('#cell-2 math-field.editable');
  const sympyCheckbox = page.locator('#use-sympy-mode-2');
  await expect(cmContent).toBeVisible();

  // 2. Edit function definition to MyFunc([any])=[none]
  await funcDefField.click({ clickCount: 3 });
  await funcDefField.type('MyFunc([any])=[none]');
  await page.keyboard.press('Escape');

  // 3. Edit Python code (blur explicitly so focusout commits on all browsers)
  await cmContent.click();
  await cmContent.press(`${modifierKey}+a`);
  await cmContent.press('Backspace');
  await cmContent.type('def calculate(x):\nreturn 3*x');
  await cmContent.blur();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await pollFloatResult(0).toBeCloseTo(12000, precision);
  await expect(page.locator('#result-units-0')).toHaveText('');
  await expect(page.locator('#result-value-1')).toContainText('MyFunc');
  await expect(page.locator('#cell-2 pre')).not.toBeAttached();

  // 4. Enable SymPy mode -> symbolic query MyFunc(a)= now evaluates to 3*a
  await expect(sympyCheckbox).not.toBeChecked();
  await sympyCheckbox.check();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(sympyCheckbox).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(12000, precision);
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`3 \cdot a`);

  // 5. Edit Python code again with stdout print
  await cmContent.click();
  await cmContent.press(`${modifierKey}+a`);
  await cmContent.press('Backspace');
  await cmContent.type("def calculate(x):\nprint('hi')\nreturn 5*x");
  await cmContent.blur();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(cmContent).toContainText('return 5*x');
  await pollFloatResult(0).toBeCloseTo(20000, precision);
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`5 \cdot a`);
  await expect(page.locator('#cell-2 pre')).toContainText('hi');

  // 6. Disable SymPy mode -> MyFunc(a)= reverts to unevaluated symbolic function call
  await sympyCheckbox.uncheck();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(sympyCheckbox).not.toBeChecked();
  await pollFloatResult(0).toBeCloseTo(20000, precision);
  await expect(page.locator('#result-value-1')).toContainText('MyFunc');

  // 7. Update function definition input/output units to MyFunc([km])=[s]
  await funcDefField.click({ clickCount: 3 });
  await funcDefField.type('MyFunc([km])=[s]');
  await page.keyboard.press('Escape');

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await pollFloatResult(0).toBeCloseTo(20, precision);
  await expect(page.locator('#result-units-0')).toHaveText('s');
  await expect(page.locator('#result-value-1')).toContainText('MyFunc');

  // Undo all edits step-by-step
  await page.getByRole('button', { name: 'Undo Edit Code Cell Function Definition' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await pollFloatResult(0).toBeCloseTo(20000, precision);
  await expect(page.locator('#result-units-0')).toHaveText('');

  await page.getByRole('button', { name: 'Undo Disable Code Cell SymPy Mode' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(sympyCheckbox).toBeChecked();
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`5 \cdot a`);

  await page.getByRole('button', { name: 'Undo Edit Code Cell Code' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(cmContent).toContainText('return 3*x');
  await expect(cmContent).not.toContainText('return 5*x');
  await expect(page.locator('#cell-2 pre')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(12000, precision);
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`3 \cdot a`);

  await page.getByRole('button', { name: 'Undo Enable Code Cell SymPy Mode' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(sympyCheckbox).not.toBeChecked();
  await expect(page.locator('#result-value-1')).toContainText('MyFunc');

  await page.getByRole('button', { name: 'Undo Edit Code Cell Code' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(cmContent).not.toContainText('return 3*x');

  await page.getByRole('button', { name: 'Undo Edit Code Cell Function Definition' }).click();
  await page.getByRole('button', { name: 'Undo Insert Code Cell' }).click();
  await expect(page.locator('#cell-2')).not.toBeAttached();

  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo all edits back to final state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  await page.getByRole('button', { name: 'Redo Insert Code Cell' }).click();
  await expect(cmContent).toBeVisible();

  await page.getByRole('button', { name: 'Redo Edit Code Cell Function Definition' }).click();
  await page.getByRole('button', { name: 'Redo Edit Code Cell Code' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(cmContent).toContainText('return 3*x');
  await pollFloatResult(0).toBeCloseTo(12000, precision);

  await page.getByRole('button', { name: 'Redo Enable Code Cell SymPy Mode' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(sympyCheckbox).toBeChecked();
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`3 \cdot a`);

  await page.getByRole('button', { name: 'Redo Edit Code Cell Code' }).click();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await expect(cmContent).toContainText('return 5*x');
  await expect(page.locator('#cell-2 pre')).toContainText('hi');
  await expect(page.locator('#result-value-1')).toHaveText(String.raw`5 \cdot a`);

  await page.getByRole('button', { name: 'Redo Disable Code Cell SymPy Mode' }).click();
  await expect(sympyCheckbox).not.toBeChecked();

  await page.getByRole('button', { name: 'Redo Edit Code Cell Function Definition' }).click();
  await expect(page.locator('#redo')).toBeDisabled();
  await page.waitForSelector('.status-footer', { state: 'detached' });
  await pollFloatResult(0).toBeCloseTo(20, precision);
  await expect(page.locator('#result-units-0')).toHaveText('s');
  await expect(page.locator('#result-value-1')).toContainText('MyFunc');
});

test('Test fluid cell function, fluid model, and inputs/outputs undo/redo', async () => {
  const pollFloatResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Set up downstream math cells for each stage so FluidCell edits are contiguous on the undo stack
  await page.locator('#cell-0 >> math-field.editable').type('WaterDGivenTP(20[degC],1[atm])=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('VGivenTP(20[degC],1[atm])=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-2 >> math-field.editable').type('CustomV(20[degC],1[atm])=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-3 >> math-field.editable').type('HumidAirTwbGivenPRhT(1[atm],0.5,75[degF])=');
  await page.keyboard.press('Escape');

  // 1. Insert Fluid Cell (defaults to Water, D given T and P -> WaterDGivenTP)
  await page.locator('#add-fluid-cell').click();
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  // 2. Change Output to Viscosity (WaterVGivenTP)
  await page.locator('#output-selector-4').selectOption({ label: 'V - Viscosity - [Pa s]' });
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#result-value-0')).toContainText('WaterDGivenTP');

  // 3. Disable "Use fluid name in function name" (VGivenTP)
  await page.locator('#use-fluid-name-in-symbol-4').uncheck();
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await pollFloatResult(1).toBeCloseTo(0.00100159614312059, precision);

  // 4. Re-enable "Use fluid name in function name" (WaterVGivenTP)
  await page.locator('#use-fluid-name-in-symbol-4').check();
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#result-value-1')).toContainText('VGivenTP');

  // 5. Edit custom Function Name to CustomV
  await page.locator('#fluid-symbol-4 math-field.editable').click({ clickCount: 3 });
  await page.locator('#fluid-symbol-4 math-field.editable').type('CustomV');
  await page.keyboard.press('Escape');
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await pollFloatResult(2).toBeCloseTo(0.00100159614312059, precision);

  // 6. Change Fluid to HumidAir (resets to H given T, W, P -> HumidAirHGivenTWP)
  await page.locator('#fluid-selector-4').selectOption('HumidAir');
  await expect(page.locator('#input3-selector-4')).toHaveValue('P');
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#result-value-2')).toContainText('CustomV');

  // 7. Change Output to Wet-Bulb Temperature (Twb)
  await page.locator('#output-selector-4').selectOption({ label: 'Twb - Wet-Bulb Temperature - [K]' });

  // 8. Change Input 1 to P (conflicts with Input 3 = P -> validation error)
  await page.locator('#input1-selector-4').selectOption('P');
  await expect(page.locator('#cell-4 div.error')).toContainText('Three unique inputs are required');

  // 9. Change Input 2 to Rh (still conflicts on Input 1 == Input 3 == P)
  await page.locator('#input2-selector-4').selectOption({ label: 'Rh - Relative humidity in [0, 1]' });
  await expect(page.locator('#cell-4 div.error')).toContainText('Three unique inputs are required');

  // 10. Change Input 3 to T -> resolves conflict and defines HumidAirTwbGivenPRhT (62.5467 degF = 290.1204 K)
  await page.locator('#input3-selector-4').selectOption('T');
  await expect(page.locator('#cell-4 div.error')).not.toBeAttached();
  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await pollFloatResult(3).toBeCloseTo(290.1203921799679, precision-1);
  await expect(page.locator('#result-units-3')).toHaveText('K');

  // Undo FluidCell checkpoints 10..1
  await page.getByRole('button', { name: 'Undo Change Fluid Cell Input 3' }).click();
  await expect(page.locator('#cell-4 div.error')).toContainText('Three unique inputs are required');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Input 2' }).click();
  await expect(page.locator('#input2-selector-4')).toHaveValue('W');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Input 1' }).click();
  await expect(page.locator('#cell-4 div.error')).not.toBeAttached();
  await expect(page.locator('#input1-selector-4')).toHaveValue('T');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Output' }).click();
  await expect(page.locator('#output-selector-4')).toHaveValue('H');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Fluid' }).click();
  await expect(page.locator('#fluid-selector-4')).toHaveValue('Water');
  await expect(page.locator('#input3-selector-4')).not.toBeAttached();
  await expect(page.locator('#output-selector-4')).toHaveValue('V');
  await pollFloatResult(2).toBeCloseTo(0.00100159614312059, precision);

  await page.getByRole('button', { name: 'Undo Edit Fluid Cell Function Name' }).click();
  await expect(page.locator('#result-value-2')).toContainText('CustomV');

  await page.getByRole('button', { name: 'Undo Enable Using Fluid Name in Fluid Cell Function Name' }).click();
  await expect(page.locator('#use-fluid-name-in-symbol-4')).not.toBeChecked();
  await pollFloatResult(1).toBeCloseTo(0.00100159614312059, precision);

  await page.getByRole('button', { name: 'Undo Disable Using Fluid Name in Fluid Cell Function Name' }).click();
  await expect(page.locator('#use-fluid-name-in-symbol-4')).toBeChecked();
  await expect(page.locator('#result-value-1')).toContainText('VGivenTP');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Output' }).click();
  await expect(page.locator('#output-selector-4')).toHaveValue('D');
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  await page.getByRole('button', { name: "Undo Insert Fluid Properties Cell" }).click();
  await expect(page.locator('#cell-4')).not.toBeAttached();

  // Undo math cell setup back to clean sheet
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
    await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  }
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo all edits back to final state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
    await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  }

  await page.getByRole('button', { name: "Redo Insert Fluid Properties Cell" }).click();
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  await page.getByRole('button', { name: 'Redo Change Fluid Cell Output' }).click();
  await page.getByRole('button', { name: 'Redo Disable Using Fluid Name in Fluid Cell Function Name' }).click();
  await pollFloatResult(1).toBeCloseTo(0.00100159614312059, precision);

  await page.getByRole('button', { name: 'Redo Enable Using Fluid Name in Fluid Cell Function Name' }).click();
  await page.getByRole('button', { name: 'Redo Edit Fluid Cell Function Name' }).click();
  await pollFloatResult(2).toBeCloseTo(0.00100159614312059, precision);

  await page.getByRole('button', { name: 'Redo Change Fluid Cell Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Output' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Input 1' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Input 2' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Input 3' }).click();

  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#cell-4 div.error')).not.toBeAttached();
  await pollFloatResult(3).toBeCloseTo(290.1203921799679, precision-1);
});

test('Test fluid cell sheet fluid, concentration, constant name, and custom mixture undo/redo', async () => {
  const pollFloatResult = (cellIndex) =>
    expect.poll(async () => {
      const text = await page
        .locator(`#result-value-${cellIndex}`)
        .evaluateAll((els) => els[0]?.textContent ?? '');
      return parseLatexFloat(text);
    });

  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  await page.locator('#cell-0 >> math-field.editable').type('DGivenTP(20[degC],1[atm])=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-1 >> math-field.editable').type('MolarMass=');
  await page.keyboard.press('Escape');

  await page.locator('#add-math-cell').click();
  await page.locator('#cell-2 >> math-field.editable').type('AirMM=');
  await page.keyboard.press('Escape');

  // 1. Insert Fluid Cell
  await page.locator('#add-fluid-cell').click();

  // 2. Enable Use sheet fluid (switches symbol from WaterDGivenTP -> DGivenTP on sheet Water)
  await page.locator('#use-sheet-fluid-3').check();
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  // 3. Change sheet fluid to Ethylene Glycol - aq
  await page.locator('#fluid-selector-3').selectOption({ label: 'Ethylene Glycol - aq' });
  const initialConc = await page.locator('#concentration-input-3').inputValue();

  // 4. Edit solution concentration to 0.3
  await page.locator('#concentration-input-3').fill('0.3');
  await pollFloatResult(0).toBeCloseTo(1038.04550699919, precision);

  // 5. Disable Use sheet fluid (reverts cell to its local Water config while keeping DGivenTP)
  await page.locator('#use-sheet-fluid-3').uncheck();
  await expect(page.locator('#concentration-input-3')).not.toBeAttached();
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  // 6. Re-enable Use sheet fluid (reconnects to Ethylene Glycol - aq at 0.3)
  await page.locator('#use-sheet-fluid-3').check();
  await expect(page.locator('#concentration-input-3')).toHaveValue('0.3');
  await pollFloatResult(0).toBeCloseTo(1038.04550699919, precision);

  // 7. Switch sheet fluid to CustomMixture and 8. Select trivial constant output MolarMass
  await page.locator('#fluid-selector-3').selectOption('CustomMixture');
  await page.locator('#output-selector-3').selectOption({ label: 'MolarMass - Molar mass - [kg/mol]' });

  // 9..12. Configure Argon (0.0092) + Nitrogen (0.7812) -> incomplete sum triggers error
  await page.locator('#fluid-component-selector-3-0').selectOption({ label: 'Argon' });
  await page.locator('#fluid-component-mole-fraction-3-0').fill('0.0092');
  await page.locator('#fluid-component-selector-3-1').selectOption({ label: 'Nitrogen' });
  await page.locator('#fluid-component-mole-fraction-3-1').fill('0.7812');
  await expect(page.locator('#cell-3 div.error')).toContainText('All mole fractions must add up to 1');

  // 13. Add 3rd mixture row (auto-fills remaining mole fraction 0.2096 with blank fluid)
  await page.locator('#add-row-3').click();
  await expect(page.locator('#fluid-component-selector-3-2')).toBeVisible();

  // 14. Select Oxygen for 3rd component -> valid mixture (0.028958600656 kg/mol)
  await page.locator('#fluid-component-selector-3-2').selectOption({ label: 'Oxygen' });
  await expect(page.locator('#cell-3 div.error')).not.toBeAttached();
  await pollFloatResult(1).toBeCloseTo(0.028958600656, precision);

  // 15. Edit trivial constant name from MolarMass -> AirMM
  await page.locator('#fluid-symbol-3 math-field.editable').click({ clickCount: 3 });
  await page.locator('#fluid-symbol-3 math-field.editable').type('AirMM');
  await page.keyboard.press('Escape');
  await pollFloatResult(2).toBeCloseTo(0.028958600656, precision);

  // 16. Delete 3rd mixture row -> sum drops below 1.0 and triggers validation error
  await page.locator('#delete-row-3-2').click();
  await expect(page.locator('#fluid-component-selector-3-2')).not.toBeAttached();
  await expect(page.locator('#cell-3 div.error')).toContainText('All mole fractions must add up to 1');

  // Undo FluidCell checkpoints 16..1
  await page.getByRole('button', { name: 'Undo Delete Fluid Cell Custom Mixture Row' }).click();
  await expect(page.locator('#cell-3 div.error')).not.toBeAttached();
  await pollFloatResult(2).toBeCloseTo(0.028958600656, precision);

  await page.getByRole('button', { name: 'Undo Edit Fluid Cell Constant Name' }).click();
  await pollFloatResult(1).toBeCloseTo(0.028958600656, precision);
  await expect(page.locator('#result-value-2')).toHaveText('AirMM');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Mixture Component' }).click();
  await expect(page.locator('#cell-3 div.error')).toContainText('Unknown fluid');

  await page.getByRole('button', { name: 'Undo Add Fluid Cell Custom Mixture Row' }).click();
  await expect(page.locator('#fluid-component-selector-3-2')).not.toBeAttached();
  await expect(page.locator('#cell-3 div.error')).toContainText('All mole fractions must add up to 1');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Mixture Component Mole Fraction' }).click();
  await page.getByRole('button', { name: 'Undo Change Fluid Cell Mixture Component' }).click();
  await page.getByRole('button', { name: 'Undo Change Fluid Cell Mixture Component Mole Fraction' }).click();
  await page.getByRole('button', { name: 'Undo Change Fluid Cell Mixture Component' }).click();

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Output' }).click();
  await expect(page.locator('#output-selector-3')).toHaveValue('D');

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Fluid' }).click();
  await expect(page.locator('#concentration-input-3')).toHaveValue('0.3');
  await pollFloatResult(0).toBeCloseTo(1038.04550699919, precision);

  await page.getByRole('button', { name: 'Undo Fluid Cell Enable Use Sheet Fluid' }).click();
  await expect(page.locator('#use-sheet-fluid-3')).not.toBeChecked();
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  await page.getByRole('button', { name: 'Undo Fluid Cell Disable Use Sheet Fluid' }).click();
  await expect(page.locator('#use-sheet-fluid-3')).toBeChecked();
  await pollFloatResult(0).toBeCloseTo(1038.04550699919, precision);

  await page.getByRole('button', { name: 'Undo Edit Fluid Cell Solution Concentration' }).click();
  await expect(page.locator('#concentration-input-3')).toHaveValue(initialConc);

  await page.getByRole('button', { name: 'Undo Change Fluid Cell Fluid' }).click();
  await expect(page.locator('#fluid-selector-3')).toHaveValue('Water');
  await pollFloatResult(0).toBeCloseTo(998.207150467928, precision);

  await page.getByRole('button', { name: 'Undo Fluid Cell Enable Use Sheet Fluid' }).click();
  await expect(page.locator('#use-sheet-fluid-3')).not.toBeChecked();
  await expect(page.locator('#result-value-0')).toContainText('DGivenTP');

  await page.getByRole('button', { name: /^Undo Insert Fluid (Properties )?Cell$/ }).click();
  await expect(page.locator('#cell-3')).not.toBeAttached();

  // Undo math cell setup back to clean sheet
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();
    await page.getByRole('button', { name: 'Undo Insert Math Cell' }).click();
  }
  await page.getByRole('button', { name: 'Undo Edit Math Cell' }).click();

  await page.waitForSelector('text=Updating...', { state: 'detached' });
  await expect(page.locator('#save-sheet ~ div.dot')).not.toBeVisible();

  // Redo all edits back to final state
  await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Redo Insert Math Cell' }).click();
    await page.getByRole('button', { name: 'Redo Edit Math Cell' }).click();
  }

  await page.getByRole('button', { name: /^Redo Insert Fluid (Properties )?Cell$/ }).click();
  await page.getByRole('button', { name: 'Redo Fluid Cell Enable Use Sheet Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Edit Fluid Cell Solution Concentration' }).click();
  await pollFloatResult(0).toBeCloseTo(1038.04550699919, precision);

  await page.getByRole('button', { name: 'Redo Fluid Cell Disable Use Sheet Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Fluid Cell Enable Use Sheet Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Fluid' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Output' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Mixture Component' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Mixture Component Mole Fraction' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Mixture Component' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Mixture Component Mole Fraction' }).click();
  await page.getByRole('button', { name: 'Redo Add Fluid Cell Custom Mixture Row' }).click();
  await page.getByRole('button', { name: 'Redo Change Fluid Cell Mixture Component' }).click();
  await pollFloatResult(1).toBeCloseTo(0.028958600656, precision);

  await page.getByRole('button', { name: 'Redo Edit Fluid Cell Constant Name' }).click();
  await pollFloatResult(2).toBeCloseTo(0.028958600656, precision);

  await page.getByRole('button', { name: 'Redo Delete Fluid Cell Custom Mixture Row' }).click();
  await expect(page.locator('#redo')).toBeDisabled();
  await expect(page.locator('#cell-3 div.error')).toContainText('All mole fractions must add up to 1');
});