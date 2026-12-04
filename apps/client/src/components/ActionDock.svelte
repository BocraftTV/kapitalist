<script lang="ts">
  // The turn buttons plus the prompt panels. Sticky at the bottom in portrait, top of the side column in landscape.
  // Buttons are enabled only by `game.allowed`.
  import type { GameViewMessage } from "@kapitalist/shared";
  import type { Snippet } from "svelte";
  import { spectatorText } from "../lib/game-text.js";
  import { formatMoney } from "../lib/money.js";

  let {
    game,
    me,
    myTurn,
    finished,
    onroll,
    onendturn,
    onpayjail,
    onusejailcard,
    children,
  }: {
    game: GameViewMessage;
    me: string;
    myTurn: boolean;
    finished: boolean;
    onroll: () => void;
    onendturn: () => void;
    onpayjail: () => void;
    onusejailcard: () => void;
    children?: Snippet;
  } = $props();

  const bankrupt = $derived(game.bankruptPlayerIds.includes(me));
  const jailed = $derived(game.jail[me] !== undefined);
</script>

<section class="dock" aria-label="Aktionen">
  {#if !finished}
    {#if bankrupt}
      <p class="spectator">{spectatorText()}</p>
    {:else}
      <div class="actions">
        <button disabled={!game.allowed.rollDice} onclick={onroll}>Würfeln</button>
        {#if jailed && myTurn}
          <button class="secondary" disabled={!game.allowed.payJailFee} onclick={onpayjail}>
            {formatMoney(game.jailFee)} zahlen
          </button>
        {/if}
        {#if game.allowed.useJailCard}
          <button class="secondary" onclick={onusejailcard}>Freibrief nutzen</button>
        {/if}
        <button class="secondary" disabled={!game.allowed.endTurn} onclick={onendturn}>
          Zug beenden
        </button>
      </div>
    {/if}
  {/if}
  {@render children?.()}
</section>

<style>
  .dock {
    animation: k-slide-up var(--motion-base) var(--ease-out) both;
    position: sticky;
    bottom: 0;
    z-index: var(--z-sticky, 10);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-height: 55dvh;
    overflow-y: auto;
    padding: 0.5rem 0.75rem max(0.5rem, env(safe-area-inset-bottom));
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .actions button {
    flex: 1 1 auto;
    min-height: var(--tap);
  }
  .spectator {
    margin: 0;
    color: var(--muted);
  }
  @media (orientation: landscape) and (min-width: 640px) {
    .dock {
      position: static;
      order: -1;
      max-height: none;
      overflow-y: visible;
      padding-bottom: 0.5rem;
      border: 1px solid var(--line);
      border-radius: 10px;
    }
  }
</style>
