<script lang="ts">
  // Confirmation in a Sheet: the cancel button has the focus first (first focusable in the footer), Escape cancels.
  // The text names what happens; the server still checks everything.
  import Sheet from "./Sheet.svelte";

  let {
    text,
    confirmLabel,
    onconfirm,
    oncancel,
  }: {
    text: string;
    confirmLabel: string;
    onconfirm: () => void;
    oncancel: () => void;
  } = $props();
</script>

<Sheet label="Bestätigen" role="alertdialog" width="26rem" onclose={oncancel}>
  <p class="text">{text}</p>
  {#snippet footer()}
    <button class="secondary" onclick={oncancel}>Abbrechen</button>
    <button onclick={onconfirm}>{confirmLabel}</button>
  {/snippet}
</Sheet>

<style>
  .text {
    margin: 0;
    line-height: 1.4;
  }
</style>
