<script lang="ts">
  // Two dice with pips. The numbers come from the view; `tumble` adds a short rotate/scale overlay that ends on them.
  import { pips } from "../lib/dice.js";

  let { dice, tumble = false }: { dice: [number, number]; tumble?: boolean } = $props();

  const CELL = 12;
  const OFFSET = 8;
</script>

<div class="dice" role="img" aria-label={`Würfel: ${dice[0]} und ${dice[1]}`}>
  {#each dice as face, i (i)}
    <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" class:tumble style:--spin={i === 0 ? 1 : -1}>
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
  .tumble {
    animation: dice-tumble var(--motion-dice) var(--ease-out) both;
  }
  @keyframes dice-tumble {
    0% {
      transform: rotate(calc(var(--spin) * -540deg)) scale(0.5);
    }
    70% {
      transform: rotate(calc(var(--spin) * 20deg)) scale(1.15);
    }
    100% {
      transform: rotate(0deg) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tumble {
      animation: none;
    }
  }
</style>
