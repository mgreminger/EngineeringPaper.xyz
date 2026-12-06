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