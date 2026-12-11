<script module lang="ts">
  import { MathfieldElement } from "mathlive";
  import appState, { getTopUndoEntry, amendUndoEntry } from "./stores.svelte";
  import { mathCellChanged, triggerSaveNeeded } from "./stores.svelte";

  MathfieldElement.fontsDirectory = `${window.location.protocol}//${window.location.host}/mathlive/fonts`;
  MathfieldElement.soundsDirectory = `${window.location.protocol}//${window.location.host}/mathlive/sounds`;
  MathfieldElement.computeEngine = null;
  MathfieldElement.plonkSound = null;

  let nextParseToken = 0;
  const latestParseToken = new WeakMap<object, number>();
</script>

<script lang="ts">
  import { INLINE_SHORTCUTS, MAX_MATRIX_COLS } from "./constants";
  import { inMatrix } from "./utility";
  import type { DataTableInfo, MathFieldTypes } from "./parser/types";
  import type { ParsingResult } from "./parser/LatexToSympy";
  import { getInitialParsingState, type ParsingState } from "./parser/utility";
  import { tick, untrack } from "svelte";

  interface BaseProps {
    latex: string;
    idAttr?: string;
    hidden?: boolean;
    enter?: () => void;
    shiftEnter?: () => void;
    modifierEnter?: () => void;
    update?: () => void;
    commit?: () => void;
    dataTableInfo?: DataTableInfo;
  }

  interface EditableProps extends BaseProps {
    editable: true;
    type: MathFieldTypes;
    parsingState: ParsingState;
  }

  interface NonEditableProps extends BaseProps {
    editable?: false;
    type?: MathFieldTypes;
    parsingState?: ParsingState;
  }

  type Props = NonEditableProps | EditableProps

  let {
    latex = $bindable(""),
    type = "math",
    parsingState = $bindable(getInitialParsingState()),
    editable = false,
    hidden = false,
    idAttr,
    enter,
    shiftEnter,
    modifierEnter,
    update,
    commit,
    dataTableInfo
  }: Props = $props();

  const id = appState.nextParserId++;
  let mathLiveField: MathfieldElement = $state();
  let lastKnownLatex = "";
  let isDirty = false;
  let pendingNewLatex = false;
  let newLatex: string;
  let parsingPromise: Promise<ParsingResult | void> = Promise.resolve();
  let enterPending = false;

  async function setPendingLatex(immediate = false): Promise<void> {
    await parsingPromise;
    if (pendingNewLatex && mathLiveField) {

      let startingPosition = mathLiveField.position;
      isDirty = true;
      latex = newLatex;
      pendingNewLatex = false;

      await tick();

      if (immediate) {
        if (mathLiveField.hasFocus()) {
          if (startingPosition > mathLiveField.lastOffset) {
            startingPosition = mathLiveField.lastOffset;
          }
          mathLiveField.position = startingPosition;
        }
        await parsingPromise;
        pendingNewLatex = false; // needed to prevent the unlikely scenario where an immediateUpdate leads to an infinite loop
      }
    }
  }

  export function getMathField() {
    return mathLiveField;
  }

  export function blur() {
    if (mathLiveField) {
      mathLiveField.blur();
    }
  }
  export function focus() {
    if (mathLiveField) {
      mathLiveField.focus();
    }
  }

  function handleMathFieldUpdate(e?: Event) {
    isDirty = true;
    pendingNewLatex = false;
    latex = mathLiveField.value;
    lastKnownLatex = latex;
  } 

  let isDeadKeyActive = false;

  async function handleKeyDown(e: KeyboardEvent) {
    if (isDeadKeyActive && e.key === '^') {
      e.stopImmediatePropagation();
      isDeadKeyActive = false;
      return; 
    }

    isDeadKeyActive = false;

    switch (e.key) {
      case 'Dead':
        e.stopImmediatePropagation();
        isDeadKeyActive = true;
        break;
      case 'Tab': 
        if(!e.shiftKey) {
          e.preventDefault();
          let hasPlaceholder = false;
          let startingPosition: number | undefined;
          if ( !mathLiveField.value.includes('placeholder') ) {
            startingPosition = mathLiveField.position;
            mathLiveField.executeCommand('moveAfterParent');
          } else {
            hasPlaceholder = true
          }
          if (hasPlaceholder || startingPosition === mathLiveField.position) {
            mathLiveField.executeCommand('moveToNextPlaceholder');
          }
        }
        break;
      case '|':
        e.preventDefault();
        mathLiveField.executeCommand(['insert', '|']);
        break;
      case 'Enter':
        if (!mathLiveField.shadowRoot?.querySelector(".ui-menu-container")) {
          e.preventDefault();
          if (enterPending) break;
          enterPending = true;
          try {
            await tick();
            let lastPromise: Promise<ParsingResult | void> | undefined;
            while (parsingState.parsePending && parsingPromise !== lastPromise) {
              lastPromise = parsingPromise;
              await parsingPromise;
            }
            if (!mathLiveField?.hasFocus()) {
              break;
            }
            if (pendingNewLatex && !e.shiftKey && !e[appState.modifierKey]) {
              await setPendingLatex();
            } else if(e.shiftKey) {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              shiftEnter?.();
            } else if(e[appState.modifierKey]) {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              modifierEnter?.();
            } else {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              enter?.();
            }
          } finally {
            enterPending = false;
          }
        }
        break;
      case '*': 
        if (e[appState.modifierKey]) {
          e.preventDefault();
          mathLiveField.executeCommand(['insert', '\\times']);
        }
        break;
      case "'":
        if (e[appState.modifierKey]) {
          e.preventDefault();
          mathLiveField.executeCommand(['insert', '^{\\mathrm{T}}']);
        }
        break;
      case '"':
        e.preventDefault();
        if (mathLiveField.mode === 'text') {
          mathLiveField.executeCommand(['switchMode', 'math', '', '']);
        } else {
          mathLiveField.executeCommand(['switchMode', 'text', '', '']);
        }
        break;
      case "F10":
        if(e.shiftKey) {
          e.preventDefault();
          //@ts-ignore
          mathLiveField.showMenu();
        }
        break;
      case "e":
      case "E":
        if (e[appState.modifierKey]) {
          e.preventDefault();
          mathLiveField.executeCommand(['insert', '#@\\cdot10^{#?}']);
        }
        break;
    }
  }

  function handleFocusIn() {
    appState.activeMathField = mathLiveField;
  }

  let focusOutPending = false;

  async function handleFocusOut() {
    if (focusOutPending || !mathLiveField || mathLiveField.hasFocus()) {
      return;
    }

    focusOutPending = true;
    try {
      appState.activeMathField = null;

      if (parsingState.parsingError) {
        // there is a parsing error, invalidate existing results after leaving cell
        appState.resultsInvalid = true;
      }

      if (!parsingState.parsePending && pendingNewLatex) {
        isDirty = true;
        latex = newLatex;
        pendingNewLatex = false;
      }

      const wasDirty = isDirty;
      const prevTop = getTopUndoEntry();
      if (isDirty && mathLiveField.isConnected) {
        isDirty = false;
        commit?.();
      }
      const committedEntry = getTopUndoEntry() !== prevTop ? getTopUndoEntry() : undefined;
      const latexAtCommit = latex;

      await tick();

      let iterations = 0;
      while (
        (parsingState.parsePending || pendingNewLatex) &&
        mathLiveField &&
        !mathLiveField.hasFocus() &&
        iterations++ < 5
      ) {
        if (parsingState.parsePending) {
          await parsingPromise;
          await tick();
        }
        if (!parsingState.parsePending && pendingNewLatex && mathLiveField && !mathLiveField.hasFocus()) {
          if (newLatex === latex) {
            pendingNewLatex = false;
            break;
          }
          await setPendingLatex();
        }
      }

      if (parsingState.parsingError) {
        appState.resultsInvalid = true;
      }

      if (mathLiveField && !mathLiveField.hasFocus()) {
        isDirty = false;
        if (wasDirty && latex !== latexAtCommit && mathLiveField.isConnected) {
          if (committedEntry) {
            amendUndoEntry(committedEntry);
          } else {
            commit?.();
          }
        }
      }
    } finally {
      focusOutPending = false;
    }
  }

  function hasSelection(mf: MathfieldElement): boolean {
    return Boolean(mf.selection.ranges.reduce((acum, range) => acum + Math.abs(range[1]-range[0]), 0) > 0);
  }

  function getContextMenuItems(mf: MathfieldElement, editable: boolean) {
    return [
      {
        label: 'Insert Row Above',
        onMenuSelect: () => mf.executeCommand('addRowBefore'),
        visible: () => editable && inMatrix(mf),
      },
      {
        label: 'Insert Row Below',
        onMenuSelect: () => mf.executeCommand('addRowAfter'),
        visible: () => editable && inMatrix(mf),
      },
      {
        label: 'Insert Column Left',
        onMenuSelect: () => mf.executeCommand('addColumnBefore'),
        visible: () => editable && inMatrix(mf),
      },
      {
        label: 'Insert Column Right',
        onMenuSelect: () => mf.executeCommand('addColumnAfter'),
        visible: () => editable && inMatrix(mf),
      },
      {
        label: 'Delete Row',
        onMenuSelect: () => mf.executeCommand('removeRow'),
        visible: () => editable && inMatrix(mf),
      },
      {
        label: 'Delete Column',
        onMenuSelect: () => mf.executeCommand('removeColumn'),
        visible: () => editable && inMatrix(mf),
      },
      {
        type: 'divider',
      },
      {
        label: 'Undo',
        onMenuSelect: () => mf.executeCommand('undo'),
        visible: editable,
        enabled: () => mf.canUndo(),
        keyboardShortcut: 'meta+Z',
      },
      {
        label: 'Redo',
        onMenuSelect: () => mf.executeCommand('redo'),
        visible: editable,
        enabled: () => mf.canRedo(),
        keyboardShortcut: appState.modifierKey === "ctrlKey" ? 'meta+Y' : 'meta+Shift+Z',
      },
      {
        type: 'divider',
      },
      {
        label: 'Cut',
        onMenuSelect: () => mf.executeCommand('cutToClipboard'),
        visible: editable,
        enabled: () => hasSelection(mf),
        keyboardShortcut: 'meta+X',
      },
      {
        label: 'Copy',
        onMenuSelect: () => mf.executeCommand('copyToClipboard'),
        keyboardShortcut: 'meta+C',
      },
      {
        label: navigator.clipboard.readText ? 'Paste' : 'Paste with Keyboard',
        id: 'paste',
        onMenuSelect: () => mf.executeCommand('pasteFromClipboard'),
        visible: editable,
        enabled: Boolean(navigator.clipboard.readText),
        keyboardShortcut: 'meta+V',
      },
      {
        label: 'Delete',
        onMenuSelect: () => mf.executeCommand(['insert', '']),
        visible: editable,
        enabled: () => hasSelection(mf),
      },
      {
        label: 'Select All',
        id: 'select-all',
        keyboardShortcut: 'meta+A',
        onMenuSelect: () => mf.executeCommand('selectAll'),
      },
    ];
  }

  const keybindingsToExclude = [
    "ctrl+[Minus]",
    "shift+[Escape]",
    "[Escape]",
    "[IntlBackslash]",
    "alt+[Backslash]",
    "\\"
  ];

  function getKeybindings(mf: MathfieldElement) {
    return [
      ...mf.keybindings.filter((value) => !keybindingsToExclude.includes(value.key)),
    ]
  }

   // workaround needed for move cell inlineShortcuts bug (also impacts menuItems and keybindings)
  function setup() {
    if (editable) {
      mathLiveField.mathVirtualKeyboardPolicy = "manual";
      mathLiveField.inlineShortcutTimeout = 0;
      mathLiveField.smartSuperscript = false;
      mathLiveField.inlineShortcuts = INLINE_SHORTCUTS;

      mathLiveField.mathModeSpace = '\\:';

      mathLiveField.keybindings = getKeybindings(mathLiveField);
    } else {
      mathLiveField.readOnly = true;
    }

    //@ts-ignore
    mathLiveField.menuItems = getContextMenuItems(mathLiveField, editable);
  }

  $effect(() => {
    if (!editable) {
      mathLiveField.value = latex;
    } else if (mathLiveField && latex !== lastKnownLatex) {
      if (latex !== newLatex) {
        isDirty = false;
      }  
      mathLiveField.resetUndo();
      pendingNewLatex = false;
      mathLiveField.value = latex;
      lastKnownLatex = latex;
    }
  });

  $effect(() => {
    let cancelled = false;

    if (editable) {
      // These are the ONLY reactive dependencies we want to track
      const currentLatex = latex;
      const currentType = type;
      const currentDataTableInfo = $state.snapshot(dataTableInfo);

      if (currentLatex === null || currentLatex === undefined) {
        console.warn('Attempt to parse null or undefined latex value');
        untrack(() => {
          if (parsingState?.parsePending) {
            latestParseToken.set(parsingState, ++nextParseToken);
            parsingState.parsePending = false;
          }
        });
        return;
      }

      // Use untrack to prevent tracking state reads occurring inside the parser or stores
      untrack(() => {
        const currentParsingState = parsingState;
        const token = ++nextParseToken;
        latestParseToken.set(currentParsingState, token);
        currentParsingState.parsePending = true;

        (async () => {
          triggerSaveNeeded(true);

          const currentParse = (async () => {
            try {
              const result = await appState.parserWrapper.parseLatex(
                currentLatex,
                id,
                currentType,
                currentDataTableInfo
              );

              if (!cancelled) {
                pendingNewLatex = result.pendingNewLatex;
                newLatex = result.newLatex;
                currentParsingState.parsingError = result.parsingError;
                currentParsingState.parsingErrorMessage = result.parsingErrorMessage;
                currentParsingState.statement = result.statement;
              }

              return result;
            } finally {
              if (latestParseToken.get(currentParsingState) === token) {
                currentParsingState.parsePending = false;
              }
            }
          })();

          parsingPromise = currentParse;
          const result = await currentParse;

          if (!cancelled) {
            if (result.immediateUpdate && mathLiveField) {
              await setPendingLatex(true);
            }
            update?.();
            mathCellChanged();
          }
        })();
      }); 
    }

    // Runs before the effect re-runs or when the component unmounts
    return () => {
      cancelled = true;
    };
  });

</script>

<style>
  :root {
    --contains-highlight-backround-color: transparent;  /* covers misspelling in mathlive 0.94.8 */
    --contains-highlight-background-color: transparent;
  }

  math-field {
    font-size: 16px;
    background-color: transparent;
  }

  math-field:focus {
    outline: 5px auto Highlight;
  }

  math-field.editable {
    min-width: 2rem;
    border: solid 1px gray;
    padding-left: 2px;
    padding-right: 2px;
    padding-top: 1px;
    padding-bottom: 1px;
  }

  math-field.hidden {
    visibility: hidden;
  }

  math-field.parsing-error:not(:focus) {
    background-color: #f0b9b9;
  }

  math-field:not(.editable) {
    border: none;
    margin-left: 2px;
    margin-right: 2px;
  }

  math-field::part(virtual-keyboard-toggle) {
    display: none;
  }

  math-field::part(menu-toggle) {
    display: none;
  }

  @media print {
    math-field.editable {
      border: none;
    }
  }

  math-field:not(:focus)::part(container) {
    touch-action: auto;
  }

</style>

<math-field
  id={idAttr}
  role="textbox math"
  min-font-scale=0.75
  max-matrix-cols={MAX_MATRIX_COLS}
  onfocusin={handleFocusIn}
  onfocusout={handleFocusOut}
  oninput={handleMathFieldUpdate}
  onkeydowncapture={handleKeyDown}
  onmount={setup}
  bind:this={mathLiveField}
  class:editable
  class:parsing-error={editable && parsingState.parsingError && !parsingState.parsePending}
  class:hidden
>
</math-field>