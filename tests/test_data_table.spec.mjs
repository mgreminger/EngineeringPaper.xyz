import { promises as fs } from 'fs';
import { test, expect } from '@playwright/test';
import { cot, pi, sqrt, tan, cos} from 'mathjs';

import { precision, loadPyodide, newSheet, parseLatexFloat } from './utility.mjs';

let page;

// loading pyodide takes a long time (especially in resource constrained CI environments)
// load page once and use for all tests in this file
test.beforeAll(async ({ browser }) => {page = await loadPyodide(browser, page);} );

// give each test a blank sheet to start with (this doesn't reload pyodide)
test.beforeEach(async () => {await newSheet(page)});

test('Test table assign no units', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('11');
  await page.keyboard.press('Enter');
  await page.keyboard.type('22');
  await page.keyboard.press('Enter');
  await page.keyboard.type('0');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 11 \\ 22 \\ 0 \end{bmatrix}`);

  // add row and make sure the result updates
  await page.locator("#data-table-input-1-2-0").click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('33');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 11 \\ 22 \\ 0 \\ 33 \end{bmatrix}`);
});

test('Test table assign with units', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('11');
  await page.keyboard.press('Enter');
  await page.keyboard.type('22');
  await page.keyboard.press('Enter');
  await page.keyboard.type('0');

  await page.locator('#parameter-units-1-0 >> math-field').type('[m]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 11\left\lbrack m\right\rbrack  \\ 22\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \end{bmatrix}`);

  // add row and make sure the result updates
  await page.locator("#data-table-input-1-2-0").click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('33');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 11\left\lbrack m\right\rbrack  \\ 22\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \\ 33\left\lbrack m\right\rbrack  \end{bmatrix}`);
});

test('Test computed column with and without units and adding/deleting rows/cols', async () => {
  await page.setLatex(0, String.raw`Col3=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('11');
  await page.keyboard.press('Tab');
  await page.keyboard.type('44');
  await page.keyboard.press('Tab');
  await page.keyboard.type('22');
  await page.keyboard.press('Tab');
  await page.keyboard.type('55');
  await page.keyboard.press('Enter');
  await page.keyboard.type('0');

  await page.locator('#add-col-1').click();

  await page.setLatex(1, String.raw`Col1+Col2=`, 2);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe('Col3');

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(55, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(77, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(content.trim()).toBe('');

  // switch to an assign instead of a query
  await page.setLatex(1, String.raw`Col3=2\cdot\left(Col1+Col2\right)`, 2);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 110 \\ 154 \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(110, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(154, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(content.trim()).toBe('');

  // switch to an assign plus query
  await page.setLatex(1, String.raw`Col3=3\cdot\left(Col1+Col2\right)=`, 2);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 165 \\ 231 \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(165, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(231, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(content.trim()).toBe('');

  // add value to last row of second column
  await page.locator("#data-table-input-1-2-1").type('10');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 165 \\ 231 \\ 30 \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(165, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(231, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(parseFloat(content)).toBeCloseTo(30, precision);

  // add units to only first column (should cause dimension error)
  await page.locator('#parameter-units-1-0 >> math-field').type('[m]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-0 >> text=Dimension Error')).toBeAttached();
  await expect(page.locator('#parameter-name-1-2 >> text=Dimension Error')).toBeAttached();

  // add units to second column to fix dimension error
  await page.locator('#parameter-units-1-1 >> math-field').type('[m]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 165\left\lbrack m\right\rbrack  \\ 231\left\lbrack m\right\rbrack  \\ 30\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(165, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(231, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(parseFloat(content)).toBeCloseTo(30, precision);

  await page.locator('#parameter-units-1-2 >> math-field').click({clickCount: 3});
  await expect(page.locator('#parameter-units-1-2 >> text=\\left\\lbrack m\\right\\rbrack')).toBeAttached();

  // specify custom output units for calculated column
  await page.setLatex(1, String.raw`Col3=3\cdot\left(Col1+Col2\right)=\left\lbrack mm\right\rbrack`, 2);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 165\left\lbrack m\right\rbrack  \\ 231\left\lbrack m\right\rbrack  \\ 30\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(165000, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(231000, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(parseFloat(content)).toBeCloseTo(30000, precision);

  await page.locator('#parameter-units-1-2 >> math-field').click({clickCount: 3});
  await expect(page.locator('#parameter-units-1-2 >> text=\\left\\lbrack mm\\right\\rbrack')).toBeAttached();

  // update one data table value and make sure results update
  await page.locator('#data-table-input-1-1-1').click({clickCount: 3});
  await page.locator('#data-table-input-1-1-1').type('3');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 165\left\lbrack m\right\rbrack  \\ 75\left\lbrack m\right\rbrack  \\ 30\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(165000, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(75000, precision);

  content = await page.textContent('#grid-cell-1-2-2');
  expect(parseFloat(content)).toBeCloseTo(30000, precision);

  await page.locator('#parameter-units-1-2 >> math-field').click({clickCount: 3});
  await expect(page.locator('#parameter-units-1-2 >> text=\\left\\lbrack mm\\right\\rbrack')).toBeAttached();

  // delete first row
  await page.locator('#delete-row-1-0').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 75\left\lbrack m\right\rbrack  \\ 30\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(75000, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(30000, precision);

  await expect(page.locator('#grid-cell-1-2-0')).toBeHidden();

  await page.locator('#parameter-units-1-2 >> math-field').click({clickCount: 3});
  await expect(page.locator('#parameter-units-1-2 >> text=\\left\\lbrack mm\\right\\rbrack')).toBeAttached();

  // delete first col
  await page.locator('#delete-col-1-0').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#parameter-name-1-1 >> text=Some results do not evaluate to a finite real value, which cannot be displayed in a data table')).toBeAttached();

  // update calculated column equation to no longer reference missing column
  await page.setLatex(1, String.raw`Col3=3\cdot Col2=\left\lbrack mm\right\rbrack`, 1);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 9\left\lbrack m\right\rbrack  \\ 30\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-1');
  expect(parseFloat(content)).toBeCloseTo(9000, precision);

  content = await page.textContent('#grid-cell-1-1-1');
  expect(parseFloat(content)).toBeCloseTo(30000, precision);

  await expect(page.locator('#grid-cell-1-0-2')).toBeHidden();

  await page.locator('#parameter-units-1-1 >> math-field').click({clickCount: 3});
  await expect(page.locator('#parameter-units-1-1 >> text=\\left\\lbrack mm\\right\\rbrack')).toBeAttached();

  // add text to first column first row data table input to force the vector to be zero size
  await page.locator('#data-table-input-1-0-0').type('a');

  await expect(page.locator('#grid-cell-1-0-0 >> text=Data table must contain numeric values')).toBeAttached();
  await expect(page.locator('text=Attempt to use empty column "Col2" in a data table calculation')).toBeAttached();

  // update calculation to not use empty column
  await page.setLatex(1, String.raw`Col3=Col4`, 1);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#parameter-name-1-1 >> text=Some results do not evaluate to a finite real value, which cannot be displayed in a data table')).toBeAttached();

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`Col4`);

  // add new column and make sure parameter id list updates to include new column
  await page.locator('#add-col-1').click();

  await expect(page.locator('text=Attempt to use empty column "Col4" in a data table calculation')).toBeAttached();

  // add value to first entry of new column and make sure everything updates
  await page.locator('#data-table-input-1-0-2').type('7');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 7 \end{bmatrix}`);

  content = await page.textContent('#grid-cell-1-0-1');
  expect(parseFloat(content)).toBeCloseTo(7, precision);

  content = await page.textContent('#grid-cell-1-1-1');
  expect(content.trim()).toBe('');
});

test('Test auto grow with range output', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeAttached();

  await expect(page.locator('#data-table-input-1-9-1')).toBeHidden();

  await page.setLatex(1, String.raw`Col1=\mathrm{range}\left(10\right)`, 0);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \\ 5 \\ 6 \\ 7 \\ 8 \\ 9 \\ 10 \end{bmatrix}`);

  await expect(page.locator('#data-table-input-1-9-1')).toBeAttached();

  content = await page.textContent('#grid-cell-1-0-0');
  expect(parseFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#grid-cell-1-1-0');
  expect(parseFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#grid-cell-1-2-0');
  expect(parseFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#grid-cell-1-3-0');
  expect(parseFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#grid-cell-1-4-0');
  expect(parseFloat(content)).toBeCloseTo(5, precision);

  content = await page.textContent('#grid-cell-1-5-0');
  expect(parseFloat(content)).toBeCloseTo(6, precision);

  content = await page.textContent('#grid-cell-1-6-0');
  expect(parseFloat(content)).toBeCloseTo(7, precision);

  content = await page.textContent('#grid-cell-1-7-0');
  expect(parseFloat(content)).toBeCloseTo(8, precision);

  content = await page.textContent('#grid-cell-1-8-0');
  expect(parseFloat(content)).toBeCloseTo(9, precision);

  content = await page.textContent('#grid-cell-1-9-0');
  expect(parseFloat(content)).toBeCloseTo(10, precision);
});

test('Test table assign with base temperature units', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.keyboard.type('-40');
  await page.keyboard.press('Enter');
  await page.keyboard.type('100');

  await page.locator('#parameter-units-1-0 >> math-field').type('[degC]');

  await page.setLatex(1, String.raw`Col1=\left\lbrack degF\right\rbrack`, 1);

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent('#grid-cell-1-0-1');
  expect(parseFloat(content)).toBeCloseTo(32, 12);

  content = await page.textContent('#grid-cell-1-1-1');
  expect(parseFloat(content)).toBeCloseTo(-40, precision);

  content = await page.textContent('#grid-cell-1-2-1');
  expect(parseFloat(content)).toBeCloseTo(212, 12);
});

test('Test linear interpolation', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'Title for testing purposes only, will be deleted from database automatically');

  await page.locator('#add-data-table-cell').click();

  await page.locator('#add-col-1').click();

  await page.locator('#data-table-input-1-0-0').click();

  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');

  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('6');
  await page.keyboard.press('Enter');

  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('16');
  await page.keyboard.press('Tab');
  await page.keyboard.type('-6');

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByLabel('Copy function name to').click();

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(1)=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // change output and make sure result changes
  await page.locator('#output-radio-1-0-2').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // change input and make sure result updates
  await page.locator('#input-radio-1-0-1-0').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(9, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // add units to inputs and outputs
  await page.locator('#parameter-units-1-1 >> math-field').type('[m]');
  await page.locator('#parameter-units-1-2 >> math-field').type('[s]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-0 >> text=Dimension Error')).toBeAttached();

  // update query to fix dimension error
  await page.locator('#cell-0 >> math-field.editable').click({clickCount: 3});
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(2[m])=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('s');

  // save sheet to database
  await page.click('#upload-sheet');
  await page.click('text=Confirm');
  await page.waitForSelector('#shareable-link');
  const sheetUrl = new URL(await page.$eval('#shareable-link', el => el.value));
  await page.click('[aria-label="Close the modal"]');

  // clear contents by creating a new sheet
  await page.locator('#new-sheet').click();

  // go back to page that was just saved
  await page.evaluate(() => window.history.back());
  await page.locator('h3 >> text=Retrieving Sheet').waitFor({state: 'detached', timeout: 5000});

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('s');

  // make sure extrapolation generates an error
  await page.locator('#cell-0 >> math-field.editable').click({clickCount: 3});
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(17[m])=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');

  await expect(page.locator('text=Attempt to extrapolate with the interpolation function')).toBeAttached();

});

test('Test linear interpolation with scaled and offset units', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'Title for testing purposes only, will be deleted from database automatically');

  await page.locator('#add-data-table-cell').click();

  await page.locator('#data-table-input-1-0-0').click();

  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1.7918');
  await page.keyboard.press('Enter');

  await page.keyboard.type('20');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1.0026');
  await page.keyboard.press('Enter');

  await page.keyboard.type('50');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0.5471');

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByLabel('Copy function name to').click();

  // add units to inputs and outputs
  await page.locator('#parameter-units-1-0 >> math-field').type('[degC]');
  await page.locator('#parameter-units-1-1 >> math-field').type('[cP]');

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(10[degC])=[cP]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1.3972, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('cP');

});

test('Test polyfit (quadratic and linear)', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'Title for testing purposes only, will be deleted from database automatically');

  await page.locator('#add-data-table-cell').click();

  await page.locator('#add-col-1').click();

  await page.locator('#data-table-input-1-0-0').click();

  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');

  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('6');
  await page.keyboard.press('Enter');

  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('16');
  await page.keyboard.press('Tab');
  await page.keyboard.type('-6');

  await page.getByRole('button', { name: 'Add Polyfit' }).click();
  await page.getByLabel('Order:').fill('2');
  await page.getByLabel('Copy function name to').click();

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(1.1)=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1.21, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // change output and make sure result changes
  await page.locator('#output-radio-1-0-2').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8.79, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // change input and order
  await page.getByLabel('Order:').fill('1');
  await page.locator('#input-radio-1-0-1-0').click();

  // add units to inputs and outputs
  await page.locator('#parameter-units-1-1 >> math-field').type('[m]');
  await page.locator('#parameter-units-1-2 >> math-field').type('[s]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-0 >> text=Dimension Error')).toBeAttached();

  // update query to fix dimension error
  await page.locator('#cell-0 >> math-field.editable').click({clickCount: 3});
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(2[m])=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('s');

  // save sheet to database
  await page.click('#upload-sheet');
  await page.click('text=Confirm');
  await page.waitForSelector('#shareable-link');
  const sheetUrl = new URL(await page.$eval('#shareable-link', el => el.value));
  await page.click('[aria-label="Close the modal"]');

// clear contents by creating a new sheet
  await page.locator('#new-sheet').click();
  await expect(page.getByRole('heading', { name: 'New Sheet' })).toBeVisible();

  // go back to page that was just saved
  await page.evaluate(() => window.history.back());
  await expect(
    page.getByRole('heading', {
      name: 'Title for testing purposes only, will be deleted from database automatically',
    })
  ).toBeVisible({ timeout: 5000 });
  await page.locator('h3 >> text=Retrieving Sheet').waitFor({ state: 'detached', timeout: 5000 });

  await page.waitForSelector('text=Updating...', { state: 'detached' });

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(8, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('s');

  // query symbolic version of polyfit
  await page.locator('#cell-0 >> math-field.editable').click({clickCount: 3});
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(x)=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('10.0 - 1.0 \\cdot x');
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test excel file import with headers and no units', async () => {
  await page.setLatex(0, String.raw`col1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`\alpha_1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`\sigma_{initial}=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(4, String.raw`col3=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(5, String.raw`G=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/headers_no_units.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1 \\ 0 \\ 3 \\ 1 \\ -20.3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9 \\ 8 \\ 7 \\ 0 \\ -1 \\ -2 \\ -3 \\ -3.4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0 \\ 1 \\ 2 \\ 3 \\ 4 \\ 5 \\ 6 \\ 7 \\ 8 \\ 9 \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4 \\ 5 \\ 6 \\ 7 \end{bmatrix}`);

});

test('Test excel file import with headers and units', async () => {
  await page.setLatex(0, String.raw`col1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`\alpha_1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`\sigma_{initial}=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(4, String.raw`col3=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(5, String.raw`G=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/headers_and_units.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 1\left\lbrack m\right\rbrack  \\ -20.3\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9\left\lbrack s\right\rbrack  \\ 8\left\lbrack s\right\rbrack  \\ 7\left\lbrack s\right\rbrack  \\ 0\left\lbrack s\right\rbrack  \\ -1\left\lbrack s\right\rbrack  \\ -2\left\lbrack s\right\rbrack  \\ -3\left\lbrack s\right\rbrack  \\ -3.4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0\left\lbrack m\right\rbrack  \\ 1000\left\lbrack m\right\rbrack  \\ 2000\left\lbrack m\right\rbrack  \\ 3000\left\lbrack m\right\rbrack  \\ 4000\left\lbrack m\right\rbrack  \\ 5000\left\lbrack m\right\rbrack  \\ 6000\left\lbrack m\right\rbrack  \\ 7000\left\lbrack m\right\rbrack  \\ 8000\left\lbrack m\right\rbrack  \\ 9000\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack K\right\rbrack  \\ 5\left\lbrack K\right\rbrack  \\ 6\left\lbrack K\right\rbrack  \\ 7\left\lbrack K\right\rbrack  \end{bmatrix}`);

});

test('Test excel file without headers', async () => {
  await page.setLatex(0, String.raw`A=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`C=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`D=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(4, String.raw`F=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(5, String.raw`G=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/no_headers.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1 \\ 0 \\ 3 \\ 1 \\ -20.3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9 \\ 8 \\ 7 \\ 0 \\ -1 \\ -2 \\ -3 \\ -3.4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0 \\ 1 \\ 2 \\ 3 \\ 4 \\ 5 \\ 6 \\ 7 \\ 8 \\ 9 \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4 \\ 5 \\ 6 \\ 7 \end{bmatrix}`);

});

test('Test csv file import with headers and units', async () => {
  await page.setLatex(0, String.raw`col1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`\alpha_1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`\sigma_{initial}=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(4, String.raw`col3=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(5, String.raw`G=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/headers_and_units.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 1\left\lbrack m\right\rbrack  \\ -20.3\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9\left\lbrack s\right\rbrack  \\ 8\left\lbrack s\right\rbrack  \\ 7\left\lbrack s\right\rbrack  \\ 0\left\lbrack s\right\rbrack  \\ -1\left\lbrack s\right\rbrack  \\ -2\left\lbrack s\right\rbrack  \\ -3\left\lbrack s\right\rbrack  \\ -3.4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0\left\lbrack m\right\rbrack  \\ 1000\left\lbrack m\right\rbrack  \\ 2000\left\lbrack m\right\rbrack  \\ 3000\left\lbrack m\right\rbrack  \\ 4000\left\lbrack m\right\rbrack  \\ 5000\left\lbrack m\right\rbrack  \\ 6000\left\lbrack m\right\rbrack  \\ 7000\left\lbrack m\right\rbrack  \\ 8000\left\lbrack m\right\rbrack  \\ 9000\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack K\right\rbrack  \\ 5\left\lbrack K\right\rbrack  \\ 6\left\lbrack K\right\rbrack  \\ 7\left\lbrack K\right\rbrack  \end{bmatrix}`);

});

test('Test csv export and reload', async () => {
  await page.setLatex(0, String.raw`col1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`\alpha_1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`\sigma_{initial}=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(4, String.raw`col3=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(5, String.raw`G=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/headers_and_units.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 1\left\lbrack m\right\rbrack  \\ -20.3\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9\left\lbrack s\right\rbrack  \\ 8\left\lbrack s\right\rbrack  \\ 7\left\lbrack s\right\rbrack  \\ 0\left\lbrack s\right\rbrack  \\ -1\left\lbrack s\right\rbrack  \\ -2\left\lbrack s\right\rbrack  \\ -3\left\lbrack s\right\rbrack  \\ -3.4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0\left\lbrack m\right\rbrack  \\ 1000\left\lbrack m\right\rbrack  \\ 2000\left\lbrack m\right\rbrack  \\ 3000\left\lbrack m\right\rbrack  \\ 4000\left\lbrack m\right\rbrack  \\ 5000\left\lbrack m\right\rbrack  \\ 6000\left\lbrack m\right\rbrack  \\ 7000\left\lbrack m\right\rbrack  \\ 8000\left\lbrack m\right\rbrack  \\ 9000\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack K\right\rbrack  \\ 5\left\lbrack K\right\rbrack  \\ 6\left\lbrack K\right\rbrack  \\ 7\left\lbrack K\right\rbrack  \end{bmatrix}`);

  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click()
  ]);

  // open a different file first to make sure results change
  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/headers_no_units.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet', exact: true }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1 \\ 0 \\ 3 \\ 1 \\ -20.3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9 \\ 8 \\ 7 \\ 0 \\ -1 \\ -2 \\ -3 \\ -3.4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0 \\ 1 \\ 2 \\ 3 \\ 4 \\ 5 \\ 6 \\ 7 \\ 8 \\ 9 \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4 \\ 5 \\ 6 \\ 7 \end{bmatrix}`);

  // re-open csv file that was previously saved to make sure results are still the same
  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles(await download.path());
  });

  await page.getByRole('button', { name: 'Import Spreadsheet', exact: true }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});

  // need to fix latex parameter name since that won't survive the round trip
  await page.setLatex(6, String.raw`\sigma_{initial}`, 3);

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4.1\left\lbrack m\right\rbrack  \\ 0\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 1\left\lbrack m\right\rbrack  \\ -20.3\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 9\left\lbrack s\right\rbrack  \\ 8\left\lbrack s\right\rbrack  \\ 7\left\lbrack s\right\rbrack  \\ 0\left\lbrack s\right\rbrack  \\ -1\left\lbrack s\right\rbrack  \\ -2\left\lbrack s\right\rbrack  \\ -3\left\lbrack s\right\rbrack  \\ -3.4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1.1\times 10^{30} \\ -1.2\times 10^{-30} \\ 0 \\ 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0\left\lbrack m\right\rbrack  \\ 1000\left\lbrack m\right\rbrack  \\ 2000\left\lbrack m\right\rbrack  \\ 3000\left\lbrack m\right\rbrack  \\ 4000\left\lbrack m\right\rbrack  \\ 5000\left\lbrack m\right\rbrack  \\ 6000\left\lbrack m\right\rbrack  \\ 7000\left\lbrack m\right\rbrack  \\ 8000\left\lbrack m\right\rbrack  \\ 9000\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-4`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  content = await page.textContent(`#result-value-5`);
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack K\right\rbrack  \\ 5\left\lbrack K\right\rbrack  \\ 6\left\lbrack K\right\rbrack  \\ 7\left\lbrack K\right\rbrack  \end{bmatrix}`);

});

test('Test fluid function in data table', async () => {
  await page.setLatex(0, String.raw`\rho_{3,1}=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('.1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('1.1');

  await page.locator('#parameter-units-1-0 >> math-field').type('[atm]');

  await page.setLatex(1, String.raw`P`, 0);
  await page.setLatex(1, String.raw`\rho=\mathrm{WaterDGivenTP}\left(20\left\lbrack degC\right\rbrack,P\right)`, 1);

  await page.locator('#add-fluid-cell').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(998.2117920164021, 12);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('kg^1*m^-3');

  content = await page.textContent('#grid-cell-1-0-1');
  expect(parseFloat(content)).toBeCloseTo(998.16537204293, precision);

  content = await page.textContent('#grid-cell-1-1-1');
  expect(parseFloat(content)).toBeCloseTo(998.207150467928, precision);

  content = await page.textContent('#grid-cell-1-2-1');
  expect(parseFloat(content)).toBeCloseTo(998.211792016402, precision);
});

test('Test with function that has custom units function (max)', async () => {
  await page.setLatex(0, String.raw`Col3_{2,1}=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4000');

  await page.locator('#parameter-units-1-0 >> math-field').type('[m]');
  await page.locator('#parameter-units-1-1 >> math-field').type('[mm]');

  await page.locator('#add-col-1').click();

  await page.setLatex(1, String.raw`Col3=\mathrm{max}\left(Col1,Col2\right)=`, 2);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#grid-cell-1-0-2');
  expect(parseFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#grid-cell-1-1-2');
  expect(parseFloat(content)).toBeCloseTo(4, precision);
});

test('Test with nested calculated columns', async () => {
  await page.setLatex(0, String.raw`Col4_{2,1}=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('.002');
  await page.keyboard.press('Enter');
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('.005');

  await page.locator('#parameter-units-1-0 >> math-field').type('[m]');
  await page.locator('#parameter-units-1-1 >> math-field').type('[km]');

  await page.locator('#add-col-1').click();
  await page.setLatex(1, String.raw`Col3=Col1+Col2`, 2);

  await page.locator('#add-col-1').click();
  await page.setLatex(1, String.raw`Col4=Col3\cdot Col3`, 3);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(81, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m^2');

  content = await page.textContent('#grid-cell-1-0-3');
  expect(parseFloat(content)).toBeCloseTo(9, precision);

  content = await page.textContent('#grid-cell-1-1-3');
  expect(parseFloat(content)).toBeCloseTo(81, precision);

  // delete third column and check that results update to include variable name for missing Col3
  await page.locator('#delete-col-1-2').click();
  await page.setLatex(0, String.raw`Col4=`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#parameter-name-1-2 >> text=Some results do not evaluate to a finite real value, which cannot be displayed in a data table')).toBeAttached();

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`Col3^{2}`);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test enter handling for first col output', async () => {
  await page.setLatex(0, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeVisible();

  await page.setLatex(1, String.raw`\mathrm{range}\left(1\right)=`, 0);

  await page.locator('#data-table-input-1-0-1').click();

  await page.keyboard.type('11');
  await page.keyboard.press('Enter');
  await page.keyboard.type('22');
  await page.keyboard.press('Enter');
  await page.keyboard.type('0');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 11 \\ 22 \\ 0 \end{bmatrix}`);

});

test('Test delete blank columns', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeAttached();

  await page.setLatex(1, String.raw`Col1=\mathrm{range}\left(10\right)`, 0);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \\ 5 \\ 6 \\ 7 \\ 8 \\ 9 \\ 10 \end{bmatrix}`);

  // shorten range to create blank rows
  await page.setLatex(1, String.raw`Col1=\mathrm{range}\left(5\right)`, 0);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#data-table-input-1-9-1')).toBeAttached();

  await page.locator('#delete-blank-rows-1').click();

  await expect(page.locator('#data-table-input-1-5-1')).toBeHidden();

  content = await page.textContent('#grid-cell-1-0-0');
  expect(parseFloat(content)).toBeCloseTo(1, precision);

  content = await page.textContent('#grid-cell-1-1-0');
  expect(parseFloat(content)).toBeCloseTo(2, precision);

  content = await page.textContent('#grid-cell-1-2-0');
  expect(parseFloat(content)).toBeCloseTo(3, precision);

  content = await page.textContent('#grid-cell-1-3-0');
  expect(parseFloat(content)).toBeCloseTo(4, precision);

  content = await page.textContent('#grid-cell-1-4-0');
  expect(parseFloat(content)).toBeCloseTo(5, precision);

  // make all cells blank and delete blank rows again
  // shorten range to create blank rows
  await page.setLatex(1, String.raw`Col1=`, 0);

  await expect(page.locator('div.data-field >> text=5')).toBeHidden();

  await page.locator('#delete-blank-rows-1').click();

  await expect(page.locator('#data-table-input-1-1-1')).toBeHidden();
  await expect(page.locator('#data-table-input-1-0-1')).toBeAttached();

  await expect(page.locator('#delete-blank-rows-1')).toBeHidden();

  // make sure one dangling value prevents row deletion
  await page.locator('#add-row-1').click();
  await page.locator('#add-row-1').click();
  await page.locator('#add-row-1').click();
  await page.locator('#add-row-1').click();

  await page.locator('#data-table-input-1-3-1').type('12');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.locator('#delete-blank-rows-1').click();

  await expect(page.locator('#data-table-input-1-1-4')).toBeHidden();

  content = await page.textContent('#grid-cell-1-3-1');
  expect(parseFloat(content)).toBeCloseTo(12, precision);
});

test('Test greek character function name', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  // Change title
  await page.getByRole('heading', { name: 'New Sheet' }).click({ clickCount: 3 });
  await page.type('text=New Sheet', 'Title for testing purposes only, will be deleted from database automatically');

  await page.locator('#add-data-table-cell').click();

  await page.locator('#add-col-1').click();

  await page.locator('#data-table-input-1-0-0').click();

  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');

  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('6');
  await page.keyboard.press('Enter');

  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('16');
  await page.keyboard.press('Tab');
  await page.keyboard.type('-6');

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.locator('#interpolation-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#interpolation-name-1-0 >> math-field').type('alpha_1');

  await page.locator('#cell-0 >> math-field.editable').type('alpha_1');
  await page.locator('#cell-0 >> math-field.editable').press('ArrowRight');
  await page.locator('#cell-0 >> math-field.editable').type('(1)=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  await page.locator('#cell-0 >> math-field.editable').type(' ');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test interpolation and polyfit with numerical solve', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  await page.setLatex(0, String.raw`t1=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`t2=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#add-col-2').click();

  await page.locator('#parameter-units-2-0 >> math-field').type('[s]');
  await page.locator('#parameter-units-2-1 >> math-field').type('[m]');
  await page.locator('#parameter-units-2-2 >> math-field').type('[m]');

  await page.locator('#data-table-input-2-0-0').click();

  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');

  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByRole('button', { name: 'Add Polyfit' }).click();
  await page.getByRole('button', { name: 'Add Polyfit' }).click();

  await page.locator('#output-radio-2-1-2').click();
  await page.locator('#output-radio-2-3-2').click();

  await page.locator('#add-system-cell').click();
  await page.locator('#system-expression-3-0 math-field.editable').type('Interp1(t1)=Interp2(t1)');
  await page.locator('#system-parameterlist-3 math-field.editable').type('t1~0.1[s]');

  await page.locator('#add-system-cell').click();
  await page.locator('#system-expression-4-0 math-field.editable').type('Interp1(t2)=Interp2(t2)');
  await page.locator('#system-parameterlist-4 math-field.editable').type('t2~0.1[s]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(0.5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('s');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(0.5, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('s');

});

test('Test factorial function in data table', async () => {
  await page.setLatex(0, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-1-0-0')).toBeFocused();

  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await page.keyboard.type('3.00');

  await page.setLatex(1, String.raw`Col2=Col1!=`, 1);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 6 \end{bmatrix}`);

});

test('Test data table user function exponent bug', async () => {
  await page.setLatex(0, String.raw`y=2\left\lbrack m\right\rbrack^{\frac{x}{1\left\lbrack in\right\rbrack}}`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await expect(page.locator('#data-table-input-2-0-0')).toBeFocused();

  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await page.keyboard.type('3');

  await page.locator('#parameter-units-2-0 >> math-field').type('[in]');

  await page.setLatex(2, String.raw`Col2=y\left(x=Col1\right)`, 1);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`);
});

test('Test linear interpolation with plotting', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  await page.locator('#add-data-table-cell').click();

  await page.locator('#data-table-input-1-0-0').click();

  await page.keyboard.type('10');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');

  await page.keyboard.type('20');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');

  await page.keyboard.type('30');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3');

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByLabel('Copy function name to').click();

  await page.locator('#cell-0 >> math-field.editable').type('(x,');
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(x)) for (10<=x<=30)=');
  await page.locator('#cell-0 >> math-field.editable').press('Enter');

  await page.waitForSelector('div.status-footer', {state: 'detached'});
  await expect(page.locator('g.trace.scatter')).toBeVisible();
});

test('Test bilinear interpolation', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(0.5,1.5\right)=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(2.25,0.75\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/multivariable_interpolation_no_units.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.75, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('');

  await page.locator('#input-radio-2-0-1-0').check();

  await expect(page.locator('text=Attempt to extrapolate with the interpolation function')).toBeAttached();

  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(1.5,0.5\right)=`);

  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(0.75,2.25\right)=`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.75, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('');
});

test('Test bilinear interpolation with units large scale output', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(0.5\left\lbrack Pm\right\rbrack,1.5\left\lbrack fs\right\rbrack\right)=\left\lbrack EN\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(2.25\left\lbrack Pm\right\rbrack,0.75\left\lbrack fs\right\rbrack\right)=\left\lbrack EN\right\rbrack`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/multivariable_interpolation_units_large_scale.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('EN');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.75, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('EN');

  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(0.5\left\lbrack Ps\right\rbrack,1.5\left\lbrack fs\right\rbrack\right)=\left\lbrack EN\right\rbrack`);

  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(2.25\left\lbrack Pm\right\rbrack,0.75\left\lbrack fm\right\rbrack\right)=\left\lbrack EN\right\rbrack`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-0 >> text=Dimension Error: Incorrect units for input number 1 of interpolation function Interp1')).toBeVisible();
  
  await expect(page.locator('#cell-1 >> text=Dimension Error: Incorrect units for input number 2 of interpolation function Interp1')).toBeVisible();
});

test('Test bilinear interpolation with units small scale output', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(0.5\left\lbrack Pm\right\rbrack,1.5\left\lbrack fs\right\rbrack\right)=\left\lbrack aN\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(2.25\left\lbrack Pm\right\rbrack,0.75\left\lbrack fs\right\rbrack\right)=\left\lbrack aN\right\rbrack`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/multivariable_interpolation_units_small_scale.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('aN');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.75, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('aN');
});

test('Test grid data detection', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(0.5,1.5\right)=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(2.25,0.75\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/multivariable_interpolation_no_units.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  // delete 2nd row
  await page.locator('#delete-row-2-1').click();

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  // add row back at the end (makes sure out of order is okay)
  await page.locator('#data-table-input-2-10-0').click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('0.0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1.0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('-2.0');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  // add extra row with duplicate x,y
  await page.keyboard.press('Enter');
  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await page.keyboard.type('-3.0');

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  // delete extra row
  await page.locator('#delete-row-2-12').click();

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  // add extra unique x-value
  await page.locator('#data-table-input-2-1-0').fill('0.00001');

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  // restore original x-value
  await page.locator('#data-table-input-2-1-0').fill('0.00');

  await expect(page.locator('text=2D grid data detected')).toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.75, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('');
});

test('Test polyfit with 3 inputs and units', async () => {
  await page.setLatex(0, String.raw`\mathrm{Polyfit1}\left(.3\left\lbrack mm\right\rbrack,4\left\lbrack mm\right\rbrack,75\left\lbrack mm\right\rbrack\right)=\left\lbrack mm^3\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Polyfit2}\left(.3\left\lbrack mm\right\rbrack,4\left\lbrack mm\right\rbrack,75\left\lbrack mm\right\rbrack\right)=\left\lbrack mm\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`\mathrm{Polyfit3}\left(.3\left\lbrack mm\right\rbrack,4\left\lbrack mm\right\rbrack,75\left\lbrack mm\right\rbrack\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/bottle_data.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Polyfit' }).click();
  await page.getByRole('button', { name: 'Add Polyfit' }).click();
  await page.getByRole('button', { name: 'Add Polyfit' }).click();

  await page.getByLabel('Inputs:').nth(0).fill('3');
  await page.getByLabel('Inputs:').nth(0).press('Enter');
  await page.getByLabel('Order:').nth(0).fill('2');

  await page.getByLabel('Inputs:').nth(1).fill('3');
  await page.getByLabel('Inputs:').nth(1).press('Enter');
  await page.getByLabel('Order:').nth(1).fill('2');
  await page.locator('#output-radio-3-1-4').click();

  await page.getByLabel('Inputs:').nth(2).fill('3');
  await page.getByLabel('Inputs:').nth(2).press('Enter');
  await page.getByLabel('Order:').nth(2).fill('2');
  await page.locator('#output-radio-3-2-5').click();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(609460.419, 4);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('mm^3');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(2.863537011, 9);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('mm');

  content = await page.textContent(`#result-value-2`);
  expect(parseLatexFloat(content)).toBeCloseTo(14.43641628/1000, 11);
  content = await page.textContent('#result-units-2');
  expect(content).toBe('kg');

  await page.setLatex(0, String.raw`\mathrm{Polyfit1}\left(.3\left\lbrack mm\right\rbrack,4,75\left\lbrack mm\right\rbrack\right)=\left\lbrack mm^3\right\rbrack`);

  await page.setLatex(1, String.raw`\mathrm{Polyfit2}\left(.3\left\lbrack mm\right\rbrack,4\left\lbrack mm\right\rbrack,75\left\lbrack mm\right\rbrack\right)=\left\lbrack s\right\rbrack`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-0 >> text=Dimension Error: Incorrect units for input number 2 of interpolation function Polyfit1')).toBeVisible();
  
  await expect(page.locator('#cell-1 >> text=Units Mismatch')).toBeVisible();
});

test('Test non-grid multivariable linear interpolation', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(1.3,2.6\right)=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(5.1,1.1\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/plane_interpolation_no_units.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.765, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.34, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('');

  await page.locator('#input-radio-2-0-1-0').check();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  // check extrapolation detection
  await expect(page.locator('text=Attempt to extrapolate with the interpolation function')).toBeVisible();

  // delete extrapolated cell and recalculate remaining cell
  await page.locator('#delete-1').click();
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.895, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test non-grid multivariable linear interpolation with units large scale', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(1.3\left\lbrack Ym\right\rbrack,2.6\left\lbrack ys\right\rbrack\right)=\left\lbrack YN\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(5.1\left\lbrack Ym\right\rbrack,1.1\left\lbrack ys\right\rbrack\right)=\left\lbrack YN\right\rbrack`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/plane_interpolation_with_units_large_scale.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.765, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('YN');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.34, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('YN');

  // check unit checking
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(5.1\times10^{24},1.1\left\lbrack ys\right\rbrack\right)=\left\lbrack YN\right\rbrack`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#cell-1 >> text=Dimension Error: Incorrect units for input number 1 of interpolation function Interp1')).toBeVisible();
});

test('Test non-grid multivariable linear interpolation with units small scale', async () => {
  await page.setLatex(0, String.raw`\mathrm{Interp1}\left(1.3\left\lbrack Ym\right\rbrack,2.6\right)=\left\lbrack yN\right\rbrack`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`\mathrm{Interp1}\left(5.1\left\lbrack Ym\right\rbrack,1.1\right)=\left\lbrack yN\right\rbrack`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/plane_interpolation_with_units_small_scale.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await page.getByLabel('Inputs:').fill('2');
  await page.getByLabel('Inputs:').press('Enter');

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.765, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('yN');

  content = await page.textContent(`#result-value-1`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.34, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('yN');
});

test('Test auto sort for 1D linear interpolation', async () => {
  await page.setLatex(0, String.raw`Interp1\left(2.25\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/interpolation_autosort.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.75, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test 1D linear interpolation error on repeated input', async () => {
  await page.setLatex(0, String.raw`Interp1\left(2.25\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/interpolation_repeated_input.csv');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Interpolation' }).click();

  await expect(page.locator('text=2D grid data detected')).not.toBeVisible();

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('text=1D linear interpolation cannot be performed with repeated input values')).toBeVisible();

  // delete row with repeated value
  await page.locator('#delete-row-1-3').click();
  
  await expect(page.locator('text=Dimension Error')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(parseLatexFloat(content)).toBeCloseTo(8.75, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test 2D polyfit symbolic expression with known function', async () => {
  await page.setLatex(0, String.raw`Polyfit1\left(X,Y\right)=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/polyfit_symbolic.xlsx');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await page.getByRole('button', { name: 'Add Polyfit' }).click();

  await page.getByLabel('Inputs:').nth(0).fill('2');
  await page.getByLabel('Inputs:').nth(0).press('Enter');
  await page.getByLabel('Order:').nth(0).fill('2');
  await page.getByLabel('Inputs:').nth(0).press('Enter');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`4.00000000000001 \cdot X^{2} + 6.0 \cdot X \cdot Y + 1.99999999999999 \cdot X + 5.00000000000001 \cdot Y^{2} + 2.99999999999999 \cdot Y + 1.0`);
});

test('Test preserve output on conversion to input column', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=range(3)');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`);

  await page.locator('#data-table-input-1-2-0').click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('4');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);
});

test('Test lambdify error handling', async () => {
  await page.setLatex(0, String.raw`y=\sqrt{x}+\sqrt{a}`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=range(3)');

  await page.locator('#parameter-name-1-1 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-1 >> math-field').type('Col2=y(x=Col1)=');

  await page.locator('#add-math-cell').click();

  await page.setLatex(2, String.raw`Col2=`);

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#parameter-name-1-1 >> text=Some results do not evaluate to a finite real value, which cannot be displayed in a data table')).toBeAttached();

  let content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`\begin{bmatrix} \text{Data Table Calculation Error: Cannot convert expression to float} \end{bmatrix}`);
});

test('Test sheet level number formatting', async () => {
  await page.setLatex(0, String.raw`Col1=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=1000*range(3)*pi[rad]');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 3141.59265358979\left\lbrack rad\right\rbrack  \\ 6283.18530717959\left\lbrack rad\right\rbrack  \\ 9424.77796076938\left\lbrack rad\right\rbrack  \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9424.77796076938');

  // change sheet level setting number settings and make sure data table rendering updates
  await page.getByRole('button', { name: /^(?!Undo|Redo).*Sheet Settings/ }).click();

  await page.getByLabel('Significant Figures').dblclick();
  await page.getByLabel('Significant Figures').fill('4');

  await page.getByLabel('Positive Exponent Threshold').dblclick();
  await page.getByLabel('Positive Exponent Threshold').fill('3');

  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 3.142\times 10^{3}\left\lbrack rad\right\rbrack  \\ 6.283\times 10^{3}\left\lbrack rad\right\rbrack  \\ 9.425\times 10^{3}\left\lbrack rad\right\rbrack  \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.425e+3');

  // reset to default settings and make sure rendering updates as well
  await page.getByRole('button', { name: /^(?!Undo|Redo).*Sheet Settings/ }).click();
  await page.getByRole('button', { name: 'Restore Defaults' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 3141.59265358979\left\lbrack rad\right\rbrack  \\ 6283.18530717959\left\lbrack rad\right\rbrack  \\ 9424.77796076938\left\lbrack rad\right\rbrack  \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9424.77796076938');
});

test('Test column level number formatting', async () => {
  await page.setLatex(0, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=pi*range(3)');

  await page.locator('#parameter-name-1-1 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-1 >> math-field').type('Col2=1e-3*pi*range(3)');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('0.00942477796076938');

  // change column level level setting number settings and make sure data table rendering updates
  await page.getByRole('button', { name: 'Edit Column Number Format' }).nth(1).click();

  await page.getByLabel('Significant Figures').dblclick();
  await page.getByLabel('Significant Figures').fill('4');

  await page.getByLabel('Negative Exponent Threshold').dblclick();
  await page.getByLabel('Negative Exponent Threshold').fill('-2');

  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('9.425e-3');

  // save and reload document to ensure settings persist
  await page.click('#upload-sheet');
  await page.click('text=Confirm');
  await page.waitForSelector('#shareable-link');
  const sheetUrl = new URL(await page.$eval('#shareable-link', el => el.value));
  await page.click('[aria-label="Close the modal"]');

  // clear contents by creating a new sheet
  await page.locator('#new-sheet').click();

  // go back to page that was just saved
  await new Promise((resolve, _reject) => setTimeout(resolve, 500));
  await page.evaluate(() => window.history.back());
  await page.locator('h3 >> text=Retrieving Sheet').waitFor({state: 'detached', timeout: 5000});

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('9.425e-3');  

  // reset to default column settings and make sure rendering updates as well
  await page.getByRole('button', { name: 'Edit Column Number Format' }).nth(1).click();
  await page.getByRole('button', { name: 'Restore Defaults' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('0.00942477796076938');
});

test('Test column level number formatting markdown export', async () => {
  await page.setLatex(0, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({ clickCount: 3 });
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=pi*range(3)');

  await page.locator('#parameter-name-1-1 >> math-field').click({ clickCount: 3 });
  await page.locator('#parameter-name-1-1 >> math-field').type('Col2=1e-3*pi*range(3)');
  await page.keyboard.press('Escape');

  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('0.00942477796076938');

  // change column level number settings and make sure data table rendering updates
  await page.locator('#number-format-1-1').click();

  await page.getByLabel('Significant Figures').dblclick();
  await page.getByLabel('Significant Figures').fill('4');

  await page.getByLabel('Negative Exponent Threshold').dblclick();
  await page.getByLabel('Negative Exponent Threshold').fill('-2');

  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('div.status-footer', { state: 'detached' });

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('9.425e-3');

  // export the sheet as markdown, need to use download event to get the file path that the browser uses
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save Sheet to File in Various' }).click();
  await page.locator('label').filter({ hasText: 'Markdown File' }).locator('span').first().click();
  await page.locator('label').filter({ hasText: 'Center equations' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const download = await downloadPromise;
  const mdPath = await download.path();

  const reference_content = await fs.readFile('./tests/test_md_export_reference_data_table_format.md', 'utf8');
  const exported_content = await fs.readFile(mdPath, 'utf8');

  expect(exported_content).toBe(reference_content);
});

test('Test column level number formatting csv export', async () => {
  await page.setLatex(0, String.raw`Col2=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-1-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-0 >> math-field').type('Col1=pi*range(3)');

  await page.locator('#parameter-name-1-1 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-1-1 >> math-field').type('Col2=1e-3*pi*range(3)');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).not.toBeVisible();

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('0.00942477796076938');

  // change column level level setting number settings and make sure data table rendering updates
  await page.getByRole('button', { name: 'Edit Column Number Format' }).nth(1).click();

  await page.getByLabel('Significant Figures').dblclick();
  await page.getByLabel('Significant Figures').fill('4');

  await page.getByLabel('Negative Exponent Threshold').dblclick();
  await page.getByLabel('Negative Exponent Threshold').fill('-2');

  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  await expect(page.locator('#parameter-units-1-1 >> div.dot')).toBeVisible();

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 0.00314159265358979 \\ 0.00628318530717959 \\ 0.00942477796076938 \end{bmatrix}`);

  content = await page.textContent("#grid-cell-1-2-0");
  expect(content).toBe('9.42477796076938');

  content = await page.textContent("#grid-cell-1-2-1");
  expect(content).toBe('9.425e-3');

  // export as csv, number format shouldn't be applied to CSV export
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click()
  ]);

  const csvPath = await download.path();

  const reference_content = await fs.readFile('./tests/test_csv_export_reference_data_table_format.csv', 'utf8');
  const exported_content = await fs.readFile(csvPath, 'utf8');

  expect(exported_content).toBe(reference_content);
});

test('Test ods file import with row labels and no headers', async () => {
  await page.setLatex(0, String.raw`A=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/row_labels_no_headers.ods');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // make sure row lables show up with default header
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Row Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-3')).toHaveText('Row D');

  // hide row labels
  await page.locator('#hide-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-0')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-3')).not.toBeAttached();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // reshow row labels to make sure values are not lost
  await page.locator('#show-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Row Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-3')).toHaveText('Row D');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // export as csv and check against reference
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click()
  ]);

  const csvPath = await download.path();

  const reference_content = await fs.readFile('./tests/spreadsheets/row_labels_no_headers_export_reference.csv', 'utf8');
  const exported_content = await fs.readFile(csvPath, 'utf8');

  expect(exported_content).toBe(reference_content);
});

test('Test ods file import with row labels, headers, and no units', async () => {
  await page.setLatex(0, String.raw`ColA=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`ColB=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/row_labels_headers_no_units.ods');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // make sure row lables show up with default header
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-2')).toHaveText('Row C');
  await expect(page.locator('#descriptions-input-2-3')).toHaveText('');

  // hide row labels
  await page.locator('#hide-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-0')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-3')).not.toBeAttached();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // reshow row labels to make sure values are not lost
  await page.locator('#show-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-2')).toHaveText('Row C');
  await expect(page.locator('#descriptions-input-2-3')).toHaveText('');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  // export as csv and check against reference
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click()
  ]);

  const csvPath = await download.path();

  const reference_content = await fs.readFile('./tests/spreadsheets/row_labels_headers_no_units_export_reference.csv', 'utf8');
  const exported_content = await fs.readFile(csvPath, 'utf8');

  expect(exported_content).toBe(reference_content);
});

test('Test ods file import with row labels, headers, and units', async () => {
  await page.setLatex(0, String.raw`ColA=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`ColB=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/row_labels_headers_and_units.ods');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack s\right\rbrack  \\ 2\left\lbrack s\right\rbrack  \\ 3\left\lbrack s\right\rbrack  \\ 4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 6\left\lbrack m\right\rbrack  \\ 7\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`);

  // make sure row lables show up with default header
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-4')).toHaveText('Row E');

  // hide row labels
  await page.locator('#hide-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-0')).not.toBeAttached();
  await expect(page.locator('#descriptions-input-2-4')).not.toBeAttached();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack s\right\rbrack  \\ 2\left\lbrack s\right\rbrack  \\ 3\left\lbrack s\right\rbrack  \\ 4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 6\left\lbrack m\right\rbrack  \\ 7\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`);

  // reshow row labels to make sure values are not lost
  await page.locator('#show-row-labels-2').click();
  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-4')).toHaveText('Row E');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack s\right\rbrack  \\ 2\left\lbrack s\right\rbrack  \\ 3\left\lbrack s\right\rbrack  \\ 4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 6\left\lbrack m\right\rbrack  \\ 7\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`);

  // export as csv and check against reference
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click()
  ]);

  const csvPath = await download.path();

  const reference_content = await fs.readFile('./tests/spreadsheets/row_labels_headers_and_units_export_reference.csv', 'utf8');
  const exported_content = await fs.readFile(csvPath, 'utf8');

  expect(exported_content).toBe(reference_content);

  // save sheet to database
  await page.click('#upload-sheet');
  await page.click('text=Confirm');
  await page.waitForSelector('#shareable-link');
  const sheetUrl = new URL(await page.$eval('#shareable-link', el => el.value));
  await page.click('[aria-label="Close the modal"]');

  // clear contents by creating a new sheet
  await page.locator('#new-sheet').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'New Sheet' })).toBeVisible();

  // retrieve previously saved document from database
  await page.goto(sheetUrl.pathname);
  await expect(page).toHaveURL(sheetUrl.href);
  await page.locator('h3 >> text=Retrieving Sheet').waitFor({ state: 'detached', timeout: 5000 });

  await page.waitForSelector('text=Updating...', { state: 'detached' });

  await expect(page.locator('#descriptions-header-input-2')).toHaveText('Labels');
  await expect(page.locator('#descriptions-input-2-0')).toHaveText('Row A');
  await expect(page.locator('#descriptions-input-2-4')).toHaveText('Row E');

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack s\right\rbrack  \\ 2\left\lbrack s\right\rbrack  \\ 3\left\lbrack s\right\rbrack  \\ 4\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack m\right\rbrack  \\ 6\left\lbrack m\right\rbrack  \\ 7\left\lbrack m\right\rbrack  \\ 8\left\lbrack m\right\rbrack  \end{bmatrix}`);

  // delete blank rows, should do anything since row labels are longest
  await page.locator('#delete-blank-rows-2').click();
  await expect(page.locator('#descriptions-input-2-4')).toHaveText('Row E');

  // hide row labels
  await page.locator('#hide-row-labels-2').click();
  await expect(page.locator('#descriptions-input-2-4')).not.toBeAttached();
  
  // delete blank rows, show remove one row since row labels are hidden
  await page.locator('#delete-blank-rows-2').click();  

  await page.locator('#show-row-labels-2').click();
  await expect(page.locator('#descriptions-input-2-4')).not.toBeAttached();
});

test('Test row labels with interpolation', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  await page.setLatex(0, String.raw`A=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`B=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/row_labels_no_headers.ods');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \\ 4 \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5 \\ 6 \\ 7 \\ 8 \end{bmatrix}`);

  await page.getByRole('button', { name: 'Add Interpolation' }).click();
  await page.getByLabel('Copy function name to').click();

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+a');
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(1.5)=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(5.5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');

  // change output and make sure result changes
  await page.locator('#input-radio-2-0-1-0').click();

  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+a');
  await page.locator('#cell-0 >> math-field.editable').press(modifierKey+'+v');
  await page.locator('#cell-0 >> math-field.editable').type('(5.5)=');

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1.5, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('');
});

test('Test convert data table to selector table', async () => {
  await page.setLatex(0, String.raw`Dist=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`Time=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(2, String.raw`Ratio=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(3, String.raw`Temp=`);

  await page.locator('#add-data-table-cell').click();

  page.once('filechooser', async (fileChooser) => {
    await fileChooser.setFiles('./tests/spreadsheets/data_table_to_selector_table.ods');
  });

  await page.getByRole('button', { name: 'Import Spreadsheet' }).click();

  await page.waitForSelector('text=Importing spreadsheet from file', {state: 'detached'});
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  let content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack m\right\rbrack  \\ 2\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`Ratio`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`Temp`);

  // convert data table to a selector table
  await page.getByRole('button', { name: 'Convert to Selector Table' }).click();
  
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  // make sure row lables show up with default header
  await expect(page.locator('#row-label-4-0')).toHaveText('Row A');
  await expect(page.locator('#row-label-4-1')).toHaveText('Row B');
  await expect(page.locator('#row-label-4-2')).toHaveText('');
  await expect(page.locator('#row-label-4-3')).toHaveText('Row D');
  await expect(page.locator('#row-label-4-4')).toHaveText('Row E');
  await expect(page.locator('#row-label-4-5')).toHaveText('');

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('s');

  content = await page.textContent('#result-value-2');
  expect(content).toBe('Ratio');

  content = await page.textContent('#result-value-3');
  expect(content).toBe('Temp');

  // select fourth row in selector table
  await page.locator('#row-radio-4-3').check();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(7, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('s');

  content = await page.textContent('#result-value-2');
  expect(content).toBe('Ratio');

  content = await page.textContent('#result-value-3');
  expect(parseLatexFloat(content)).toBeCloseTo(11, precision);
  content = await page.textContent('#result-units-3');
  expect(content).toBe('K');

  // select last row in selector table
  await page.locator('#row-radio-4-5').check();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe('Dist');

  content = await page.textContent('#result-value-1');
  expect(content).toBe('Time');

  content = await page.textContent('#result-value-2');
  expect(parseLatexFloat(content)).toBeCloseTo(9, precision);
  content = await page.textContent('#result-units-2');
  expect(content).toBe('');

  content = await page.textContent('#result-value-3');
  expect(content).toBe('Temp');

  // Undo the selector table conversion
  await page.locator('#cell-4 >> button >> text=Undo').click();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent(`#result-value-0`);
  expect(content).toBe(String.raw`\begin{bmatrix} 1\left\lbrack m\right\rbrack  \\ 2\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-1`);
  expect(content).toBe(String.raw`\begin{bmatrix} 5\left\lbrack s\right\rbrack  \end{bmatrix}`);

  content = await page.textContent(`#result-value-2`);
  expect(content).toBe(String.raw`Ratio`);

  content = await page.textContent(`#result-value-3`);
  expect(content).toBe(String.raw`Temp`);

  // Redo the selector table conversion
  await page.getByRole('button', { name: 'Convert to Selector Table' }).click();
  
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  // check that the conversion is the same as before
  await expect(page.locator('#row-label-4-0')).toHaveText('Row A');
  await expect(page.locator('#row-label-4-1')).toHaveText('Row B');
  await expect(page.locator('#row-label-4-2')).toHaveText('');
  await expect(page.locator('#row-label-4-3')).toHaveText('Row D');
  await expect(page.locator('#row-label-4-4')).toHaveText('Row E');
  await expect(page.locator('#row-label-4-5')).toHaveText('');

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('s');

  content = await page.textContent('#result-value-2');
  expect(content).toBe('Ratio');

  content = await page.textContent('#result-value-3');
  expect(content).toBe('Temp');

  // Accept the selector table conversion
  await page.getByRole('button', { name: 'Accept' }).click();

  // Undo/accept buttons should go away
  await expect(page.getByRole('button', { name: 'Accept' })).not.toBeAttached();

  // make sure selector table is still correct
  await expect(page.locator('#row-label-4-0')).toHaveText('Row A');
  await expect(page.locator('#row-label-4-1')).toHaveText('Row B');
  await expect(page.locator('#row-label-4-2')).toHaveText('');
  await expect(page.locator('#row-label-4-3')).toHaveText('Row D');
  await expect(page.locator('#row-label-4-4')).toHaveText('Row E');
  await expect(page.locator('#row-label-4-5')).toHaveText('');

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(1, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(5, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('s');

  content = await page.textContent('#result-value-2');
  expect(content).toBe('Ratio');

  content = await page.textContent('#result-value-3');
  expect(content).toBe('Temp');
});

test('Test convert data table to slector table with calculation column', async () => {
  const modifierKey = (await page.evaluate('window.modifierKey') )=== "metaKey" ? "Meta" : "Control";

  await page.setLatex(0, String.raw`X=`);

  await page.locator('#add-math-cell').click();
  await page.setLatex(1, String.raw`Y=`);

  await page.locator('#add-data-table-cell').click();

  await page.locator('#parameter-name-2-0 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-2-0 >> math-field').type('X');

  await page.locator('#parameter-name-2-1 >> math-field').click({clickCount: 3});
  await page.locator('#parameter-name-2-1 >> math-field').type('Y=X^2');

  await page.locator('#show-row-labels-2').click();

  await page.locator('#descriptions-input-2-0').click();

  await page.keyboard.type('Cats');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');

  await page.keyboard.type('Dogs');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');

  await page.keyboard.type('Horses');
  await page.keyboard.press('Tab');
  await page.keyboard.type('4');

  await page.locator('#parameter-units-2-0 >> math-field').type('[m]');  

  await page.waitForSelector('text=Updating...', {state: 'detached'});

  let content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#result-value-1');
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack m^2\right\rbrack  \\ 9\left\lbrack m^2\right\rbrack  \\ 16\left\lbrack m^2\right\rbrack  \end{bmatrix}`);

  await page.getByRole('button', { name: 'Convert to Selector Table' }).click();
  
  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(parseLatexFloat(content)).toBeCloseTo(2, precision);
  content = await page.textContent('#result-units-0');
  expect(content).toBe('m');

  content = await page.textContent('#result-value-1');
  expect(parseLatexFloat(content)).toBeCloseTo(4, precision);
  content = await page.textContent('#result-units-1');
  expect(content).toBe('m^2');

  // make sure undo conversion works for calculated column
  await page.locator('#cell-2 >> button >> text=Undo').click();

  await page.waitForSelector('div.status-footer', {state: 'detached'});

  content = await page.textContent('#result-value-0');
  expect(content).toBe(String.raw`\begin{bmatrix} 2\left\lbrack m\right\rbrack  \\ 3\left\lbrack m\right\rbrack  \\ 4\left\lbrack m\right\rbrack  \end{bmatrix}`);

  content = await page.textContent('#result-value-1');
  expect(content).toBe(String.raw`\begin{bmatrix} 4\left\lbrack m^2\right\rbrack  \\ 9\left\lbrack m^2\right\rbrack  \\ 16\left\lbrack m^2\right\rbrack  \end{bmatrix}`);
});
