<script lang="ts">
  // Shows the open offer to everyone and the trade button. Buttons are enabled only by `game.allowed`.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { TRADE_LABELS, tradeOfferLines } from "../lib/trade-text.js";

  let {
    board,
    game,
    me,
    playerName,
    onstart,
    onaccept,
    ondecline,
    onwithdraw,
  }: {
    board: BoardDefinition | undefined;
    game: GameViewMessage;
    me: string;
    playerName: (id: string) => string;
    onstart: () => void;
    onaccept: (tradeId: number) => void;
    ondecline: (tradeId: number) => void;
    onwithdraw: () => void;
  } = $props();

  const trade = $derived(game.trade);
  const lines = $derived(trade ? tradeOfferLines(trade, board, playerName, me) : []);
  const canStart = $derived(!trade && game.allowed.proposeTrade.length > 0);
</script>

{#if trade}
  <section class="trade" aria-label="Handelsangebot">
    <h2>{lines[0]}</h2>
    {#each lines.slice(1) as line}<p>{line}</p>{/each}
    {#if game.allowed.acceptTrade || game.allowed.declineTrade || game.allowed.withdrawTrade}
      <div class="buttons">
        {#if game.allowed.acceptTrade || game.allowed.declineTrade}
          <button disabled={!game.allowed.acceptTrade} onclick={() => onaccept(trade.id)}>
            {TRADE_LABELS.accept}
          </button>
          <button class="secondary" disabled={!game.allowed.declineTrade} onclick={() => ondecline(trade.id)}>
            {TRADE_LABELS.decline}
          </button>
        {/if}
        {#if game.allowed.withdrawTrade}
          <button class="secondary" onclick={onwithdraw}>{TRADE_LABELS.withdraw}</button>
        {/if}
      </div>
    {/if}
  </section>
{:else if canStart}
  <div class="start">
    <button class="secondary" onclick={onstart}>{TRADE_LABELS.open}</button>
  </div>
{/if}

<style>
  .trade {
    margin: 0.6rem 1rem;
    padding: 0.7rem 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .start {
    margin: 0.6rem 1rem;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0.2rem 0;
    overflow-wrap: anywhere;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  button {
    min-height: var(--tap);
    touch-action: manipulation;
  }
</style>
