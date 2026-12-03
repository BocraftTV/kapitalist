<script lang="ts">
  // The board as a CSS grid ring (or a list when the square count does not fit a ring). Display only.
  import { isOwnable, type BoardDefinition } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import { groupColor } from "../boards/styles.js";
  import { ownerOf, squareLabel } from "../lib/board-text.js";
  import { rollText } from "../lib/game-text.js";
  import { formatMoney } from "../lib/money.js";
  import { ringLayout } from "../lib/ring.js";
  import DiceRoll from "./DiceRoll.svelte";

  type Game = NonNullable<RoomView["game"]>;

  interface BoardPlayer {
    id: string;
    name: string;
    seat: number;
    removed: boolean;
  }

  let {
    board,
    game,
    players,
    colorOf,
  }: {
    board: BoardDefinition;
    game: Game;
    players: BoardPlayer[];
    colorOf: (id: string) => string;
  } = $props();

  const layout = $derived(ringLayout(board.squares.length));
  const side = $derived(board.squares.length / 4 + 1);
  const lastRoll = $derived(game.lastRoll);
  const visible = $derived(
    players.filter((p) => !p.removed && !game.bankruptPlayerIds.includes(p.id)),
  );
  const rollerName = $derived(players.find((p) => p.id === lastRoll?.playerId)?.name ?? "?");
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "?";
  const onSquare = (index: number) => visible.filter((p) => (game.positions[p.id] ?? 0) === index);
  const inJail = (id: string) => Object.hasOwn(game.jail, id);
</script>

{#snippet tokens(index: number)}
  <span class="tokens">
    {#each onSquare(index) as p (p.id)}
      <span
        class="token"
        class:active={p.id === game.activePlayerId}
        class:jailed={inJail(p.id)}
        style:background={colorOf(p.id)}
        role="img"
        aria-label={inJail(p.id) ? `${p.name} (im Gefängnis)` : p.name}
      ></span>
    {/each}
  </span>
{/snippet}

{#snippet info(index: number)}
  {@const sq = board.squares[index]}
  {@const owner = ownerOf(board, index, game.owners)}
  {#if isOwnable(sq)}
    <span class="price">
      {formatMoney(sq.price)}
      {#if owner !== undefined}<span class="owner" style:background={colorOf(owner)}></span>{/if}
      {#if sq.kind === "property" && (game.buildings[sq.id] ?? 0) > 0}
        <span class="level" aria-hidden="true">{game.buildings[sq.id] === 5 ? "H" : game.buildings[sq.id]}</span>
      {/if}
      {#if game.mortgaged.includes(sq.id)}<span class="mortgage" aria-hidden="true">Hyp.</span>{/if}
    </span>
  {:else if sq?.kind === "tax"}
    <span class="price">{formatMoney(sq.amount)}</span>
  {/if}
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
  <div class="ring"
    class:dense={side >= 11}
    style:--side={side} aria-label={`Spielbrett ${board.name}`}>
    {#each board.squares as sq, i (sq.id)}
      <div
        class="square {sq.kind}"
        style:grid-row={layout[i]!.row}
        style:grid-column={layout[i]!.col}
        aria-label={squareLabel(board, i, game.owners, nameOf, game)}
        role="group"
      >
        {@render band(i)}
        <span class="name">{sq.name}</span>
        {@render info(i)}
        {@render tokens(i)}
      </div>
    {/each}
    <div class="centre" style:grid-area={`2 / 2 / ${side} / ${side}`}>{@render centre()}</div>
  </div>
{:else}
  <div class="list">
    <ol>
      {#each board.squares as sq, i (sq.id)}
        <li class="square {sq.kind}" aria-label={squareLabel(board, i, game.owners, nameOf, game)}>
          {@render band(i)}
          <span class="name">{sq.name}</span>
        {@render info(i)}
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
  .jail { background: var(--board-jail); }
  .goToJail { background: var(--board-go-to-jail); }
  .card { background: var(--board-card); }
  .ferry { background: var(--board-ferry); }
  .utility { background: var(--board-utility); }
  .tax { background: var(--board-tax); }
  .band { display: block; height: 0.4rem; margin: -0.2rem -0.3rem 0; }
  .name { overflow-wrap: anywhere; hyphens: auto; line-height: 1.15; }
  .price { display: flex; align-items: center; gap: 0.25rem; font-size: 0.7rem; }
  .owner { width: 0.7rem; height: 0.7rem; border-radius: 2px; border: 2px solid var(--owner-ring); box-sizing: border-box; }
  .level { min-width: 1rem; padding: 0 0.2rem; text-align: center; font-weight: 700; border: 1px solid var(--board-line); border-radius: 2px; }
  .mortgage { font-size: 0.65rem; padding: 0 0.2rem; border: 1px dashed var(--board-line); border-radius: 2px; }
  .dense { width: min(100%, 52rem); grid-template-rows: repeat(var(--side), minmax(3.6rem, 1fr)); }
  .dense .square { padding: 0.15rem 0.2rem; }
  .dense .band { margin: -0.15rem -0.2rem 0; }
  .dense .name { font-size: 0.7rem; line-height: 1.1; }
  .dense .price { font-size: 0.65rem; }
  .dense .token { width: 0.75rem; height: 0.75rem; }
  .tokens { display: flex; flex-wrap: wrap; gap: 0.2rem; }
  .token { width: 0.9rem; height: 0.9rem; border-radius: 50%; border: 2px solid var(--token-outline); }
  .token.jailed { border-style: dashed; }
  .token.active { outline: 2px solid var(--token-outline); outline-offset: 1px; }
  .centre { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.5rem; background: var(--panel); text-align: center; }
  .muted { color: var(--muted); }
  .list ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .list .square { flex-direction: row; min-height: 2.75rem; }
</style>
