<script lang="ts">
  // Whose turn it is, the turn number and the two buttons. Enabled only by `game.allowed`.
  import type { GameViewMessage } from "@kapitalist/shared";
  import { turnText } from "../lib/game-text.js";

  let {
    game,
    myTurn,
    playerName,
    colorOf,
    onroll,
    onendturn,
  }: {
    game: GameViewMessage;
    myTurn: boolean;
    playerName: (id: string) => string;
    colorOf: (id: string) => string;
    onroll: () => void;
    onendturn: () => void;
  } = $props();
</script>

<header class="status">
  <div class="who" class:mine={myTurn}>
    <span class="swatch" style:background={colorOf(game.activePlayerId)}></span>
    <strong>{turnText(playerName(game.activePlayerId), myTurn)}</strong>
  </div>
  <div>Zug {game.turn}</div>
  <div class="actions">
    <button disabled={!game.allowed.rollDice} onclick={onroll}>Würfeln</button>
    <button class="secondary" disabled={!game.allowed.endTurn} onclick={onendturn}>Zug beenden</button>
  </div>
</header>

<style>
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
