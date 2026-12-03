<script lang="ts">
  // Whose turn it is, the turn number and the two buttons. Enabled only by `game.allowed`.
  import type { GameViewMessage } from "@kapitalist/shared";
  import { jailCardText } from "../lib/auction-text.js";
  import { jailNotice, spectatorText, turnText } from "../lib/game-text.js";
  import { formatMoney } from "../lib/money.js";

  let {
    game,
    me,
    myTurn,
    playerName,
    colorOf,
    onroll,
    onendturn,
    onpayjail,
    onusejailcard,
  }: {
    game: GameViewMessage;
    me: string;
    myTurn: boolean;
    playerName: (id: string) => string;
    colorOf: (id: string) => string;
    onroll: () => void;
    onendturn: () => void;
    onpayjail: () => void;
    onusejailcard: () => void;
  } = $props();

  const bankrupt = $derived(game.bankruptPlayerIds.includes(me));
  const jailed = $derived(game.jail[me] !== undefined);
</script>

<header class="status">
  <div class="who" class:mine={myTurn}>
    <span class="swatch" style:background={colorOf(game.activePlayerId)}></span>
    <strong>{turnText(playerName(game.activePlayerId), myTurn)}</strong>
  </div>
  <div>Zug {game.turn}</div>
  <div>Dein Geld: <strong>{formatMoney(game.money[me] ?? 0)}</strong></div>
  {#if (game.jailCards[me] ?? 0) > 0}<div>{jailCardText(game.jailCards[me] ?? 0)}</div>{/if}
  {#if jailed}<div class="jail">{jailNotice(game.jail[me] ?? 0)}</div>{/if}
  {#if bankrupt}
    <div class="actions"><span>{spectatorText()}</span></div>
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
    <button class="secondary" disabled={!game.allowed.endTurn} onclick={onendturn}>Zug beenden</button>
  </div>
  {/if}
</header>

<style>
  .jail {
    color: var(--danger);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1.4rem;
    padding: 0.6rem 1rem;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    margin-left: auto;
  }
  .actions button {
    min-height: var(--tap);
  }
  .who.mine strong {
    color: var(--accent);
  }
  .swatch {
    display: inline-block;
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    vertical-align: -0.1rem;
    margin-right: 0.3rem;
  }
</style>
