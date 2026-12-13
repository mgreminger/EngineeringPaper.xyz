import { SvelteMap } from 'svelte/reactivity';

import { get as idbGet } from 'idb-keyval';

import { create, type Delta } from 'jsondiffpatch';

import { debounce } from './utility';
import { cellFactory, type Cell } from './cells/Cells';
import { BaseCell, type CellTypes, type DatabaseDataTableCell } from './cells/BaseCell';
import MathCell from './cells/MathCell.svelte';
import DocumentationCell from './cells/DocumentationCell.svelte';
import TableCell from './cells/TableCell.svelte';
import DataTableCell from './cells/DataTableCell.svelte';
import PiecewiseCell from './cells/PiecewiseCell.svelte';
import SystemCell from './cells/SystemCell.svelte';
import FluidCell from './cells/FluidCell.svelte';
import CodeCell from './cells/CodeCell.svelte';
import PlotCell from './cells/PlotCell.svelte';
import InsertCell from "./cells/InsertCell";
import ImportCell from './cells/ImportCell.svelte';
import PageBreakCell from './cells/PageBreakCell';

import type { History } from './database/types';
import type { Result, FiniteImagResult, PlotResult, 
              MatrixResult, SystemResult, DataTableResult, 
              CodeCellResult, RenderResult,
              Results} from './resultTypes';
import { type Config, type InsertedSheet, type Sheet, getDefaultConfig, normalizeConfig } from './sheet/Sheet';

import type { MathfieldElement } from "mathlive";

import DOMPurify from 'dompurify';
import type { StatementsAndSystems } from './types';

import CellList from './CellList.svelte';
import { LatexParserWrapper } from './parser/parserWrapper';
import { tick } from 'svelte';

const defaultTitle = 'New Sheet';

export const debounceTime = 300;

let pyodideTimeoutRef = 0;
const pyodideTimeoutLength = 2000;

function setParsePending(parsePending: boolean) {
  appState.parsePending = parsePending;
}

type AppState = {
  currentVersion: number;
  termsVersion: number;

  parserWrapper: LatexParserWrapper;
  nextParserId: number;

  cellListElement: CellList,

  refreshCounter: bigint;
  inDebounce: boolean;
  parsePending: boolean;
  noParsingErrors: boolean;
  populatingPage: boolean;
  error: string | null;

  pyodidePromise: Promise<Boolean> | null;
  pyodideTimeout: boolean;

  pyodideWorker: Worker;
  forcePyodidePromiseRejection: () => void;

  unsavedChange: boolean;
  undoAvailable: boolean;
  undoDescription: string
  redoAvailable: boolean;
  redoDescription: string;

  autosaveNeeded: boolean;

  config: Config;
  cells: Cell[];
  title: string,
  results: (Result | FiniteImagResult | MatrixResult | DataTableResult | RenderResult | PlotResult[] | null)[];
  system_results: SystemResult[] | null;
  codeCellResults: Record<string, CodeCellResult>;
  sub_results: Map<string,(Result | FiniteImagResult | MatrixResult)>;
  resultsInvalid: boolean;
  sheetId: string;
  insertedSheets: InsertedSheet[];

  history: History;

  prefersReducedMotion: boolean;
  activeCell: number;
  activeMathField: MathfieldElement | null;

  codeGenerationSource: number | null;

  debug: boolean;

  modifierKey: "ctrlKey" | "metaKey";

  onMobile: boolean;

  inCellInsertMode: boolean;

  paperSize: "a4" | "letter";
  exportCenteredEquations: false;
}

export const appState: AppState = $state<AppState>({
  currentVersion: 20260926,
  termsVersion: 20260809,

  parserWrapper: undefined,
  nextParserId: 0,

  cellListElement: undefined,

  refreshCounter: BigInt(1),
  inDebounce: false,
  parsePending: false,
  noParsingErrors: true,
  populatingPage: false,
  error: null,

  pyodidePromise: null,
  pyodideTimeout: false,

  pyodideWorker: undefined,
  forcePyodidePromiseRejection: undefined,

  unsavedChange: false,
  undoAvailable: false,
  undoDescription: "",
  redoAvailable: false,
  redoDescription: "",

  autosaveNeeded: false,

  config: getDefaultConfig(),
  cells: [],
  title: defaultTitle,
  results: [],
  system_results: [],
  codeCellResults: {},
  sub_results: new SvelteMap(), 
  resultsInvalid: false,
  sheetId: '',
  insertedSheets: [],

  history: [],

  prefersReducedMotion: true,
  activeCell: -1,
  activeMathField: null,

  codeGenerationSource: null,

  debug: false,

  modifierKey: /Mac|iPod|iPhone|iPad/.test(navigator.platform) ? "metaKey" : "ctrlKey",

  onMobile: navigator.userAgent.includes('Mobi'),

  inCellInsertMode: false,

  paperSize: "letter",
  exportCenteredEquations: false,
});

appState.parserWrapper = new LatexParserWrapper(setParsePending);

export default appState;

export async function addCell(type: CellTypes, index?: number) {
  if (index === undefined){
    index = appState.cells.length;
  }

  let newCell: Cell;

  if (type === "math") {
    newCell = new MathCell;
  } else if (type === "documentation") {
    newCell = new DocumentationCell;
  } else if (type === "table") {
    newCell = new TableCell;
  } else if (type === "dataTable") {
    await DataTableCell.init();
    newCell = new DataTableCell;
  } else if (type === "piecewise") {
    newCell = new PiecewiseCell;
  } else if (type === "system") {
    newCell = new SystemCell;
  } else if (type === "plot") {
    await PlotCell.init();
    newCell = new PlotCell;
  } else if (type === "insert") {
    newCell = new InsertCell;
  } else if (type === "fluid") {
    await FluidCell.init();
    newCell = new FluidCell(appState.config.fluidConfig);
  } else if (type === "code") {
    await CodeCell.init();
    newCell = new CodeCell();
  } else if (type === "import") {
    newCell = new ImportCell();
  } else if (type === "pageBreak") {
    newCell = new PageBreakCell();
  } else {
    throw new Error(`Attempt to insert uninsertable cell type ${type}`);
  }

  appState.cells.splice(index, 0, newCell);

  appState.results.splice(index, 0, null);

  appState.system_results.splice(index, 0, null);

  appState.activeCell = index;

  if (type !== "insert") {
    storeUndoDiff(`Insert ${newCell.description}`);
  }
}

export function clearResults() {
  appState.results = [];
  appState.system_results = [];
  appState.codeCellResults =  {};
  appState.sub_results =  new SvelteMap(); 
}

export function handleClickInCell(index: number) {
  if (appState.activeCell !== index && !appState.inCellInsertMode)
    appState.activeCell = index;
}

export function getSheetObject(includeResults=true): Sheet {
  return {
    version: appState.currentVersion,
    config: $state.snapshot(appState.config),
    cells: appState.cells.map(x => x.serialize()).filter(item => item !== null),
    title: appState.title,
    results: includeResults ? (appState.resultsInvalid ? [] : $state.snapshot(appState.results)) : [],
    system_results: includeResults ? $state.snapshot(appState.system_results) : [],
    codeCellResults: includeResults ? $state.snapshot(appState.codeCellResults) : {},
    sub_results: includeResults ? [...$state.snapshot(appState.sub_results).entries()] : [],
    nextId: BaseCell.nextId,
    sheetId: appState.sheetId,
    insertedSheets: $state.snapshot(appState.insertedSheets)
  };
}

export function getSheetJson() {
  const sheet = getSheetObject();

  return ' ' + JSON.stringify(sheet);
}

export async function resetSheet() {
  let defaultConfig: Config;

  try {
    defaultConfig = normalizeConfig(await idbGet('defaultConfig'));
  } catch(e) {
    console.warn('Error retrieving default config for idb');
    defaultConfig = getDefaultConfig();
  }

  appState.config = defaultConfig;
  BaseCell.nextId = 0;
  DataTableCell.nextParameterId = 1;
  DataTableCell.nextInterpolationDefId = 1;
  DataTableCell.nextPolyfitDefId = 1;
  CodeCell.nextFuncId = 1;

  appState.cells = [new MathCell];
  appState.title = defaultTitle;
  appState.results = [null];
  appState.resultsInvalid = true;
  appState.system_results = [null];
  appState.sub_results = new Map();

  appState.history = [];
  appState.insertedSheets = [];
  appState.activeCell = 1;
  appState.sheetId = window.crypto.randomUUID();

  resetSheetUndoHistory();
}

let applyingSheetObject = false;

export async function applySheetObject(sheet: Sheet, fromUndoRedo = false) {
  if (applyingSheetObject) {
    console.warn('Already applying sheet object cannot apply another sheet object');
    return;
  }

  applyingSheetObject = true;

  appState.title = sheet.title;
  BaseCell.nextId = sheet.nextId;

  DataTableCell.nextParameterId = 1;
  DataTableCell.nextInterpolationDefId = 1;
  DataTableCell.nextPolyfitDefId = 1;

  CodeCell.nextFuncId = 1;

  appState.sheetId = sheet.sheetId;
  // old documents in database will not have the insertedSheets property
  appState.insertedSheets = sheet.insertedSheets ?? [];
  appState.config = normalizeConfig(sheet.config);

  try {
    appState.cells = await Promise.all(sheet.cells.map((value) => cellFactory(value, appState.config, fromUndoRedo)));
  } finally {
    applyingSheetObject = false;
  }
}


type UndoHistoryEntry = {
  delta: Delta;
  description: string;
};

const maxUndoEntries = 100;
let applyingDiff = false;

export type UndoState = {
  unchangedUndoLength: number;
  past: UndoHistoryEntry[];
  future: UndoHistoryEntry[];
  lastSnapshot: Sheet | undefined;
};

export let undoState: UndoState = {
  unchangedUndoLength: 0,
  past: [],
  future: [],
  lastSnapshot: undefined,
};

export function setUndoState(newUndoState: UndoState) {
  undoState = newUndoState;
  updateUndoState();
}

function updateUndoState() {
  appState.unsavedChange = (undoState.past.length !== undoState.unchangedUndoLength);

  if (undoState.past.length > 0) {
    appState.undoAvailable = true;
    appState.undoDescription = undoState.past[undoState.past.length-1].description;
  } else {
    appState.undoAvailable = false;
    appState.undoDescription = "";
  }

  if (undoState.future.length > 0) {
    appState.redoAvailable = true;
    appState.redoDescription = undoState.future[undoState.future.length-1].description;
  } else {
    appState.redoAvailable = false;
    appState.redoDescription = "";
  }
}

export function markSaved() {
  undoState.unchangedUndoLength = undoState.past.length;
  appState.unsavedChange = false;
}

export function resetSheetUndoHistory(setSaved = true) {
  undoState.past = [];
  undoState.future = [];

  if (setSaved) {
    undoState.unchangedUndoLength = 0;
  } else {
    undoState.unchangedUndoLength = -1;
  }

  undoState.lastSnapshot = getSheetObject(false);

  updateUndoState();
}

const diffEngine = create({
  arrays: { 
    // Disabling move detection makes array diffing exponentially faster (O(N) instead of O(N^2))
    detectMove: false
  },
});

export function storeUndoDiff(description: string) {
  if (applyingDiff || !undoState.lastSnapshot) return;
  
  const currentSnapshot = getSheetObject(false);

  let delta: Delta | undefined;
  try {
    delta = diffEngine.diff(undoState.lastSnapshot, currentSnapshot);
  } catch (error) {
    console.warn(`Error creating undo diff: ${error}`)
    resetSheetUndoHistory(false);
  }

  // jsondiffpatch returns undefined if the objects are exactly identical
  if (delta) {
    if (description === "Sheet Edit") {
      console.warn('untracked delta:');
      console.log(delta);
    }

    // If the saved state was in the future we are about to overwrite, destroy the pointer
    if (undoState.unchangedUndoLength > undoState.past.length) {
      undoState.unchangedUndoLength = -1;
    }

    undoState.past.push({delta, description});

    if (undoState.past.length > maxUndoEntries) {
      undoState.past.shift();
      undoState.unchangedUndoLength--;
    }

    console.log('storeUndoDiff()...');
    console.log(`appState.past.length=${undoState.past.length}`);
    undoState.future = []; 
    undoState.lastSnapshot = currentSnapshot;
    
    updateUndoState();
  }
}

export async function undo() {
  // Capture any dangling unsaved changes before attempting undo
  storeUndoDiff("Sheet Edit");

  if (undoState.past.length === 0) {
    return;
  }

  applyingDiff = true;

  try {
    const undoEntry = undoState.past.pop()!;
    undoState.future.push(undoEntry);

    let currentState = getSheetObject(false);
    
    diffEngine.unpatch(currentState, undoEntry.delta);
    
    undoState.lastSnapshot = currentState;
    await applySheetObject(currentState, true);
    await tick();

    console.log('undo()...');
    console.log(`appState.past.length=${undoState.past.length}`);

    updateUndoState();
    mathCellChanged();
  } catch (error) {
    console.warn(`Error applying undo diff: ${error}`)
    resetSheetUndoHistory(false);
  } finally {
    applyingDiff = false;
  }
}

export async function redo() {
  // Clear redo history if there is an untracked change
  storeUndoDiff("Sheet Edit");

  if (undoState.future.length === 0) {
    return;
  }

  applyingDiff = true;

  try {
    const redoEntry = undoState.future.pop()!;
    undoState.past.push(redoEntry);

    let currentState = getSheetObject(false);
    
    diffEngine.patch(currentState, redoEntry.delta);
    
    undoState.lastSnapshot = currentState;
    await applySheetObject(currentState, true);
    await tick();

    console.log('redo()...');
    console.log(`appState.past.length=${undoState.past.length}`);

    updateUndoState();
    mathCellChanged();
  } catch (error) {
    console.warn(`Error applying redo diff: ${error}`)
    resetSheetUndoHistory(false);
  } finally {
    applyingDiff = false;
  }
}

export function getTopUndoEntry(): UndoHistoryEntry | undefined {
  return undoState.past[undoState.past.length - 1];
}

export function amendUndoEntry(entry: UndoHistoryEntry) {
  if (applyingDiff || !undoState.lastSnapshot) return;
  const idx = undoState.past.indexOf(entry);
  if (idx === -1) return;

  const currentSnapshot = getSheetObject(false);
  const formatDiff = diffEngine.diff(undoState.lastSnapshot, currentSnapshot);
  if (!formatDiff) return;

  try {
    // Fast path: no other undo entries were pushed while parsing finished
    if (idx === undoState.past.length - 1) {
      const prev = structuredClone(undoState.lastSnapshot);
      diffEngine.unpatch(prev, entry.delta);
      const mergedDelta = diffEngine.diff(prev, currentSnapshot);
      if (mergedDelta) {
        undoState.past[idx] = { delta: mergedDelta, description: entry.description };
      } else {
        undoState.past.pop();
        if (undoState.unchangedUndoLength > undoState.past.length) {
          undoState.unchangedUndoLength = -1;
        }
      }
      undoState.lastSnapshot = currentSnapshot;
      updateUndoState();
      return;
    }

    // Slow path: another action ran before parsing finished; patch intermediate cells by cell.id
    const lastCellsById = new Map(undoState.lastSnapshot.cells.map((c) => [c.id, c]));
    const cellDiffsById = new Map<number, UndoHistoryEntry["delta"]>();
    for (const currCell of currentSnapshot.cells) {
      const prevCell = lastCellsById.get(currCell.id);
      if (prevCell) {
        const cellDelta = diffEngine.diff(prevCell, currCell);
        if (cellDelta) {
          cellDiffsById.set(currCell.id, cellDelta);
        }
      }
    }

    const snapshots: Sheet[] = [structuredClone(undoState.lastSnapshot)];
    for (let i = undoState.past.length - 1; i >= idx; i--) {
      const prev = structuredClone(snapshots[0]);
      diffEngine.unpatch(prev, undoState.past[i].delta);
      snapshots.unshift(prev);
    }

    for (let i = 1; i < snapshots.length - 1; i++) {
      for (const cell of snapshots[i].cells) {
        const cellDelta = cellDiffsById.get(cell.id);
        if (cellDelta) {
          diffEngine.patch(cell, structuredClone(cellDelta));
        }
      }
    }
    snapshots[snapshots.length - 1] = currentSnapshot;

    const updatedEntries: UndoHistoryEntry[] = [];
    for (let i = 0; i < snapshots.length - 1; i++) {
      const delta = diffEngine.diff(snapshots[i], snapshots[i + 1]);
      if (delta) {
        updatedEntries.push({ delta, description: undoState.past[idx + i].description });
      }
    }

    const removedCount = undoState.past.length - idx;
    undoState.past.splice(idx, removedCount, ...updatedEntries);
    const countDelta = updatedEntries.length - removedCount;
    if (countDelta !== 0 && undoState.unchangedUndoLength > idx) {
      undoState.unchangedUndoLength =
        undoState.unchangedUndoLength >= idx + removedCount
          ? undoState.unchangedUndoLength + countDelta
          : -1;
    }

    undoState.lastSnapshot = currentSnapshot;
    updateUndoState();
  } catch (error) {
    console.warn(`Error amending undo diff: ${error}`);
    resetSheetUndoHistory(false);
  }
}

export function incrementActiveCell() {
  if (appState.activeCell !== -1) {
    if (appState.activeCell < appState.cells.length -1 ) {
      appState.activeCell = appState.activeCell+1;
    }
  } else if (appState.cells.length > 0) {
    appState.activeCell = 0;
  }
}


export function decrementActiveCell() {
  if (appState.activeCell !== -1) {
    if (appState.activeCell > 0 ) {
      appState.activeCell = appState.activeCell-1;
    }
  } else if (appState.cells.length > 0) {
    appState.activeCell = appState.cells.length-1;
  }
}

export async function deleteCell(index: number) {
  let newCells: Cell[];
  let newResults: (Result | FiniteImagResult | MatrixResult | DataTableResult | RenderResult | PlotResult[])[];
  let newSystemResults: SystemResult[];

  const cellDescription = appState.cells[index].description;

  newCells = [...appState.cells.slice(0,index), ...appState.cells.slice(index+1)];
  newResults = [...appState.results.slice(0,index), ...appState.results.slice(index+1)];
  newSystemResults = [...appState.system_results.slice(0,index), ...appState.system_results.slice(index+1)];

  if (appState.activeCell >= newCells.length) {
    appState.activeCell = newCells.length-1;
  }

  appState.cells = newCells;
  appState.results = newResults;
  appState.system_results = newSystemResults;

  appState.resultsInvalid = true;
  
  await tick();

  triggerSaveNeeded();
  storeUndoDiff(`Delete ${cellDescription}`);
  mathCellChanged();
}

export function mathCellChanged() {
  appState.refreshCounter++;
  appState.noParsingErrors = !(appState.cellListElement?.checkParsingErrors() ?? false);

  appState.inDebounce = true;
  debounceHandleCellUpdate(appState.refreshCounter, appState.populatingPage);
}

export function triggerSaveNeeded(pendingMathCellChange = false) {
  if (pendingMathCellChange) {
    appState.refreshCounter++;
    appState.inDebounce = true;
  }

  appState.unsavedChange = true;
  appState.autosaveNeeded = true;
}

const debounceHandleCellUpdate = debounce(handleCellUpdate, debounceTime);

async function handleCellUpdate(localRefreshCounter: BigInt, firstRunAfterSheetLoad: boolean) {
  if (localRefreshCounter !== appState.refreshCounter) {
    return;
  }
  const myRefreshCount = localRefreshCounter;
  appState.inDebounce = false;
  if(appState.noParsingErrors && !firstRunAfterSheetLoad) {
    // invalidate results if all math fields are valid (while editing current cell)
    // also, don't invalidate results if sheet was just loaded without modification (populatingPage === true)
    appState.resultsInvalid = true;
    appState.error = "";
  }
  await appState.pyodidePromise;
  appState.pyodideTimeout = false;
  if (appState.cellListElement && myRefreshCount === appState.refreshCounter && appState.noParsingErrors) {
    const statementsAndSystemsObject = appState.cellListElement.getStatementsAndSystemsForPython()
    clearTimeout(pyodideTimeoutRef);
    pyodideTimeoutRef = window.setTimeout(() => appState.pyodideTimeout=true, pyodideTimeoutLength);
    if (!firstRunAfterSheetLoad) {
      appState.resultsInvalid = true;
      appState.error = "";
    }

    let neededPyodidePackages: Set<string> = new Set();
    if (statementsAndSystemsObject.fluidFunctions.length > 0) {
      neededPyodidePackages.add('coolprop');
    }
    if (statementsAndSystemsObject.interpolationFunctions.length > 0) {
      neededPyodidePackages.add('numpy');
    }
    if (statementsAndSystemsObject.interpolationFunctions
          .reduce((accum, value) => accum || (value.numInputs > 1), false)) {
      neededPyodidePackages.add('scipy');
    }
    if (statementsAndSystemsObject.interpolationFunctions
          .reduce((accum, value) => accum || (value.type === "polyfit" && value.numInputs > 1), false)) {
      neededPyodidePackages.add('scikit-learn');
    }

    for (const codeCellFunction of statementsAndSystemsObject.codeCellFunctions) {
      neededPyodidePackages = neededPyodidePackages.union(new Set(codeCellFunction.neededPyodidePackages));
    }

    appState.pyodidePromise = getResults(statementsAndSystemsObject,
                                myRefreshCount, [...neededPyodidePackages])
    .then((data: Results) => {
      clearResults();
      appState.resultsInvalid = false;
      if (!data.error && data.results.length > 0) {
        let counter = 0;
        for (const [i, cell] of appState.cells.entries()) {
          if ((cell.type === "math" || cell.type === "plot" || cell.type === "dataTable") ) {
            appState.results[i] = data.results[counter++];
          } else {
            appState.results[i] = null;
          }
        }
        while(counter < data.results.length) {
          const currentResult = data.results[counter++];
          if ("isSubResult" in currentResult && currentResult.isSubResult) {
            appState.sub_results.set(currentResult.subQueryName, currentResult);
          }
        }
      }
      appState.error = data.error;
      appState.system_results = [];
      let counter = 0;
      for (const [i, cell] of appState.cells.entries()) {
        if (cell.type === "system") {
          appState.system_results[i] = data.systemResults[counter++]
        } else {
          appState.system_results[i] = null;
        }
      }
      if (!firstRunAfterSheetLoad) {
        appState.autosaveNeeded = true;
      }
      appState.codeCellResults = data.codeCellResults ?? {};
    })
    .catch((errorMessage) => appState.error=errorMessage);
  }
}

function getResults(statementsAndSystems: StatementsAndSystems, myRefreshCount: BigInt, 
                    neededPyodidePackages: string[]) {
  return new Promise<Results>((resolve, reject) => {
    function handleWorkerMessage(e) {
      appState.forcePyodidePromiseRejection = null;
      if (e.data === "pyodide_not_available") {
        // pyodide didn't load properly
        reject("Pyodide failed to load.");
      } else if (e.data === "max_recursion_exceeded") {
        reject("Max recursion depth exceeded.")
      } else {

        if (myRefreshCount !== appState.refreshCounter) {
          reject("Stale solution, re-solving. If this message persists, make an edit to trigger a recalculation.");
        } else {
          resolve(e.data);
        }
      }
    }
    appState.forcePyodidePromiseRejection = () => reject("Restarting pyodide.")
    appState.pyodideWorker.onmessage = handleWorkerMessage;
    appState.pyodideWorker.postMessage({
      cmd: 'sheet_solve',
      data: $state.snapshot(statementsAndSystems),
      neededPyodidePackages
    });
  });
}

export function restoreDataTable(index: number, dataTableData: DatabaseDataTableCell) {
  let newCells: Cell[];
  let newResults: (Result | FiniteImagResult | MatrixResult | DataTableResult | RenderResult | PlotResult[])[];
  let newSystemResults: SystemResult[];

  newCells = [...appState.cells.slice(0,index), new DataTableCell(dataTableData), ...appState.cells.slice(index+1)];
  newResults = [...appState.results.slice(0,index), null, ...appState.results.slice(index+1)];
  newSystemResults = [...appState.system_results.slice(0,index), null, ...appState.system_results.slice(index+1)];

  if (appState.activeCell >= newCells.length) {
    appState.activeCell = newCells.length-1;
  }

  appState.cells = newCells;
  appState.results = newResults;
  appState.system_results = newSystemResults;

  appState.resultsInvalid = true;
}

DOMPurify.addHook('afterSanitizeAttributes', function(node) {
  if (node.nodeName === 'use' && node.hasAttribute('xlink:href')) {
    // Allow internal references that begin with a hash
    if (!node.getAttribute('xlink:href')?.startsWith('#')) {
      node.removeAttribute('xlink:href');
    }
  }
});
export { DOMPurify };

