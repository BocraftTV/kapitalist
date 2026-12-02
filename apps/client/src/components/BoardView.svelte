<script lang="ts">
  // The board as a CSS grid ring (or a list when the square count does not fit a ring). Display only.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { groupColor } from "../boards/styles.js";
  import { rollText } from "../lib/game-text.js";
  import { ringLayout } from "../lib/ring.js";
  import DiceRoll from "./DiceRoll.svelte";

  interface BoardPlayer {
    id: string;
    name: string;
    seat: number;
    removed: boolean;
  }

  let {
    board,
    positions,
    players,
    activePlayerId,
    lastRoll,
    colorOf,
  }: {
    board: BoardDefinition;
    positions: Record<string, number>;
    players: BoardPlayer[];
    activePlayerId: string;
    lastRoll: GameViewMessage["lastRoll"];
    colorOf: (id: string) => string;
  } = $props();

  const layout = $derived(ringLayout(board.squares.length));
  const side = $derived(board.squares.length / 4 + 1);
  const visible = $derived(players.filter((p) => !p.removed));
  const rollerName = $derived(players.find((p) => p.id === lastRoll?.playerId)?.name ?? "?");
  const onSquare = (index: number) => visible.filter((p) => (positions[p.id] ?? 0) === index);
</script>

{#snippet tokens(index: number)}
  <span class="tokens">
    {#each onSquare(index) as p (p.id)}
      <span
        class="token"
        class:active={p.id === activePlayerId}
        style:background={colorOf(p.id)}
        role="img"
        aria-label={p.name}
      ></span>
    {/each}
  </span>
{/snippet}

{#snippet band(index: number)}
  {@const sq = board.squares[index]}
  {#if sq?.kind === "property"}<span class="band" style:background={groupColor(board.id, sq.groupId)}></span>{/if}
{/snippet}

{#snippet centre()}
  {#if lastRoll}
    <DiceRoll dice={lastRoll.dice} />
    <p role="status">{rollText(lastRoll, rollerName, board)}</p>
  {:else}
    <p class="muted">Noch nicht gewürfelt.</p>
  {/if}
{/snippet}

{#if layout}
  <div class="ring" style:--side={side} aria-label={`Spielbrett ${board.name}`}>
    {#each board.squares as sq, i (sq.id)}
      <div class="square {sq.kind}" style:grid-row={layout[i]!.row} style:grid-column={layout[i]!.col}>
        {@render band(i)}
        <span class="name">{sq.name}</span>
        {@render tokens(i)}
      </div>
    {/each}
    <div class="centre" style:grid-area={`2 / 2 / ${side} / ${side}`}>{@render centre()}</div>
  </div>
{:else}
  <div class="list">
    <ol>
      {#each board.squares as sq, i (sq.id)}
        <li class="square {sq.kind}">
          {@render band(i)}
          <span class="name">{sq.name}</span>
          {@render tokens(i)}
        </li>
      {/each}
    </ol>
    <div class="centre">{@render centre()}</div>
  </div>
{/if}

<style>
  .ring { display: grid; grid-template-columns: repeat(var(--side), minmax(0, 1fr)); grid-template-rows: repeat(var(--side), minmax(3.2rem, 1fr)); gap: 2px; padding: 2px; background: var(--board-line); width: min(100%, 44rem); margin: 0 auto; }
  .square { position: relative; display: flex; flex-direction: column; justify-content: space-between; gap: 0.15rem; padding: 0.2rem 0.3rem; background: var(--board-square); color: var(--board-line); font-size: 0.8rem; min-width: 0; }
  .start { background: var(--board-start); }
  .card { background: var(--board-card); }
  .band { display: block; height: 0.4rem; margin: -0.2rem -0.3rem 0; }
  .tokens { display: flex; flex-wrap: wrap; gap: 0.2rem; }
  .token { width: 0.9rem; height: 0.9rem; border-radius: 50%; border: 2px solid var(--token-outline); }
  .token.active { outline: 2px solid var(--token-outline); outline-offset: 1px; }
  .centre { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.5rem; background: var(--panel); text-align: center; }
  .muted { color: var(--muted); }
  .list ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .list .square { flex-direction: row; min-height: 2.75rem; }
</style>
