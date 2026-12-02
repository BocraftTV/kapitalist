<script lang="ts">
  // Two dice with pips, static. The numbers come from the view.
  import { pips } from "../lib/dice.js";

  let { dice }: { dice: [number, number] } = $props();

  const CELL = 12;
  const OFFSET = 8;
</script>

<div class="dice" role="img" aria-label={`Würfel: ${dice[0]} und ${dice[1]}`}>
  {#each dice as face, i (i)}
    <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
      <rect x="2" y="2" width="40" height="40" rx="8" class="face" />
      {#each pips(face) as cell (cell)}
        <circle cx={OFFSET + (cell % 3) * CELL + 2} cy={OFFSET + Math.floor(cell / 3) * CELL + 2} r="3.2" class="pip" />
      {/each}
    </svg>
  {/each}
</div>

<style>
  .dice {
    display: inline-flex;
    gap: 0.5rem;
  }
  .face {
    fill: var(--board-square);
    stroke: var(--board-line);
    stroke-width: 2;
  }
  .pip {
    fill: var(--board-line);
  }
</style>
