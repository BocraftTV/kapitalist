<script lang="ts">
  // The public pot of the variant "Topf" in the side column.
  import { potDisplayText } from "../lib/pot-text.js";

  let { pot }: { pot: number | null } = $props();
  const text = $derived(potDisplayText(pot));
</script>

{#if text !== null}
  <p class="pot" role="status">{text}</p>
{/if}

<style>
  .pot {
    margin: 0;
    padding: 0.5rem 0.8rem;
    background: var(--panel);
    border-radius: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
</style>
