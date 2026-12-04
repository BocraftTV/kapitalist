<script lang="ts">
  // Whose turn it is, the turn number, own money and hints. Info only; the buttons live in ActionDock.
  import type { GameViewMessage } from "@kapitalist/shared";
  import { jailCardText } from "../lib/auction-text.js";
  import { finishedText, jailNotice, turnText } from "../lib/game-text.js";
  import MoneyCounter from "./MoneyCounter.svelte";

  let {
    game,
    me,
    myTurn,
    finished,
    playerName,
    colorOf,
  }: {
    game: GameViewMessage;
    me: string;
    myTurn: boolean;
    finished: boolean;
    playerName: (id: string) => string;
    colorOf: (id: string) => string;
  } = $props();

  const jailed = $derived(game.jail[me] !== undefined);
  const cards = $derived(game.jailCards[me] ?? 0);
</script>

<header class="status">
  <div class="row">
    <div class="who" class:mine={myTurn && !finished}>
      {#if !finished}<span class="swatch" style:background={colorOf(game.activePlayerId)}></span>{/if}
      <strong>
        {finished ? finishedText() : turnText(playerName(game.activePlayerId), myTurn)}
      </strong>
    </div>
    <div class="turn">Zug {game.turn}</div>
    <div class="money"><strong><MoneyCounter value={game.money[me] ?? 0} label="Kontostand" /></strong></div>
  </div>
  {#if cards > 0 || jailed}
    <div class="hints">
      {#if cards > 0}<span>{jailCardText(cards)}</span>{/if}
      {#if jailed}<span class="jail">{jailNotice(game.jail[me] ?? 0)}</span>{/if}
    </div>
  {/if}
</header>

<style>
  .status {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky, 10);
    padding: 0.4rem 0.75rem;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    font-size: 0.95rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 2rem;
  }
  .who {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .turn,
  .money {
    flex: none;
    white-space: nowrap;
  }
  .hints {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.75rem;
    font-size: 0.85rem;
  }
  .jail {
    color: var(--danger);
  }
  .who.mine strong {
    color: var(--accent);
  }
  .swatch {
    display: inline-block;
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    vertical-align: -0.1rem;
    margin-right: 0.3rem;
  }
</style>
