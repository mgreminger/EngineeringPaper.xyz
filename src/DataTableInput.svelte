<script lang="ts">
  import type { FormEventHandler } from "svelte/elements";
  import appState from "./stores.svelte";

  interface Props {
    id: string;
    textContent: string;
    error?: boolean;
    enter?: () => void;
    input: FormEventHandler<HTMLDivElement>;
    commit?: () => void;
  }

  let {
    id,
    textContent = $bindable(),
    error = false,
    enter,
    input,
    commit
  }: Props = $props();

  let lastKnownText = textContent;
  let isDirty = false;

  $effect(() => {
    if (textContent !== lastKnownText) {
      isDirty = false;
      lastKnownText = textContent;
    }
  });

  const handleInput: FormEventHandler<HTMLDivElement> = (e) => {
    isDirty = true;
    lastKnownText = e.currentTarget.textContent ?? "";
    input(e);
  };

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key == 'Enter' && !e.shiftKey && !e[appState.modifierKey]) {
      e.preventDefault();
      if (isDirty) {
        isDirty = false;
        commit?.();
      }
      enter?.();
    }
  }

  function handleFocusOut(e: FocusEvent) {
    if (isDirty && (e.currentTarget as HTMLDivElement).isConnected) {
      isDirty = false;
      commit?.();
    }
  }
</script>

<style>
  div.editable {
    margin-bottom: 0px;
    margin-left: 7px;
    min-width: 8rem;
    width: fit-content;
    border: 1px solid gray;
    border-radius: 2px;
  }

  div.editable {
    margin: 0px 0px 0px 0px;
  }

  div.editable.error:not(:focus) {
    background-color: #f0b9b9;
  }

  @media print {
    div.editable {
      border: none;
    }
  }
</style>

<div
  role="textbox"
  inputmode="decimal"
  tabindex="0"
  class="editable"
  class:error
  contenteditable="true"
  onkeydown={handleKeyDown}
  onfocusout={handleFocusOut}
  id={id}
  bind:textContent
  oninput={handleInput}
>
</div>