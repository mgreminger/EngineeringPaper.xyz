<script lang="ts">
  import appState, { triggerSaveNeeded, storeUndoDiff } from "./stores.svelte";

  interface Props {
    title: string;
  }

  let {
    title = $bindable(),
  }: Props = $props();

  let spellcheck = $state(false);

  function handleFocusOut() {
    spellcheck = false;
    storeUndoDiff("Edit Sheet Title");
  }
</script>

<style>
  h1 {
    font-size: 2rem;
    padding-left: 7px; /*only used for printing, screen padding defined below */
  }

  @media screen {
    h1 {
      padding-left: 73px;
    }

    @media (max-width: 500px) {
      h1 {
        padding-left: 34px;
      }
    }
  }

</style>

<h1
  onfocus={() => {appState.activeCell = -1; spellcheck = true}}
  onfocusout={handleFocusOut}
  contenteditable="true"
  bind:textContent={title}
  oninput={() => triggerSaveNeeded()}
  {spellcheck}
>
</h1>