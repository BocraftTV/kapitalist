<script lang="ts">
  // One side of an offer: tradeable squares as toggle buttons, a money field and a Freibrief stepper.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { parseTradeMoney, toggleSquare, tradeableOf } from "../lib/trade-text.js";

  let {
    title,
    board,
    game,
    ownerId,
    squares = $bindable(),
    moneyText = $bindable(),
    jailCards = $bindable(),
  }: {
    title: string;
    board: BoardDefinition;
    game: GameViewMessage;
    ownerId: string;
    squares: string[];
    moneyText: string;
    jailCards: number;
  } = $props();

  const nameOf = (id: string) => board.squares.find((s) => s.id === id)?.name ?? id;
  const options = $derived(tradeableOf(game, ownerId));
  const maxCards = $derived(game.jailCards[ownerId] ?? 0);
  const moneyValid = $derived(parseTradeMoney(moneyText) !== null);
</script>

<fieldset class="side">
  <legend>{title}</legend>
  {#if options.length > 0}
    <div class="squares">
      {#each options as id (id)}
        <button
          type="button"
          class="square"
          class:secondary={!squares.includes(id)}
          aria-pressed={squares.includes(id)}
          onclick={() => (squares = toggleSquare(squares, id))}
        >
          {nameOf(id)}{game.mortgaged.includes(id) ? " (Hypothek)" : ""}
        </button>
      {/each}
    </div>
  {:else}
    <p class="hint">Keine handelbaren Felder.</p>
  {/if}
  <div class="row">
    <label>
      Geld
      <input
        type="text"
        inputmode="numeric"
        enterkeyhint="done"
        pattern="[0-9]*"
        aria-invalid={!moneyValid}
        bind:value={moneyText}
      />
    </label>
    {#if maxCards > 0}
      <div class="stepper" role="group" aria-label="Freibriefe">
        <button
          type="button"
          class="secondary"
          aria-label="Ein Freibrief weniger"
          disabled={jailCards <= 0}
          onclick={() => (jailCards = Math.max(0, jailCards - 1))}>−</button
        >
        <span>{jailCards} Freibrief{jailCards === 1 ? "" : "e"}</span>
        <button
          type="button"
          class="secondary"
          aria-label="Ein Freibrief mehr"
          disabled={jailCards >= maxCards}
          onclick={() => (jailCards = Math.min(maxCards, jailCards + 1))}>+</button
        >
      </div>
    {/if}
  </div>
</fieldset>

<style>
  .side {
    margin: 0 0 0.8rem;
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  legend {
    padding: 0 0.3rem;
    font-weight: 600;
  }
  .squares {
    min-width: 0;
  }
  .square {
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .squares,
  .row,
  .stepper {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .row {
    margin-top: 0.5rem;
  }
  .hint {
    margin: 0;
  }
  button,
  input {
    min-height: var(--tap);
    touch-action: manipulation;
  }
  button {
    min-width: var(--tap);
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }
  input {
    width: 6.5rem;
    max-width: 100%;
    padding: 0 0.6rem;
    font-size: 1rem;
  }
</style>
