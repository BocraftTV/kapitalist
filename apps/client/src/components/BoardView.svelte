<script lang="ts">
  // The board as a CSS grid ring (or a list when the square count does not fit a ring). Display only.
  import { isOwnable, type BoardDefinition } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import { groupColor } from "../boards/styles.js";
  import { EMPTY_PLAN, planAnimations, type AnimationPlan } from "../lib/anim-plan.js";
  import { centreScroll, focusSquare } from "../lib/board-focus.js";
  import { ownerOf, rollSummary, squareLabel } from "../lib/board-text.js";
  import { rollText } from "../lib/game-text.js";
  import { formatMoney } from "../lib/money.js";
  import { prefersReducedMotion } from "../lib/motion.js";
  import { isolatePlayerName } from "../lib/player-name.js";
  import { ringLayout } from "../lib/ring.js";
  import DiceRoll from "./DiceRoll.svelte";
  import TokenLayer from "./TokenLayer.svelte";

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
    me,
  }: {
    board: BoardDefinition;
    game: Game;
    players: BoardPlayer[];
    colorOf: (id: string) => string;
    me?: string;
  } = $props();

  const layout = $derived(ringLayout(board.squares.length));
  const side = $derived(board.squares.length / 4 + 1);
  const lastRoll = $derived(game.lastRoll);
  const visible = $derived(
    players.filter((p) => !p.removed && !game.bankruptPlayerIds.includes(p.id)),
  );
  const rollerName = $derived(isolatePlayerName(players.find((p) => p.id === lastRoll?.playerId)?.name ?? "?"));
  const nameOf = (id: string) => isolatePlayerName(players.find((p) => p.id === id)?.name ?? "?");
  const onSquare = (index: number) => visible.filter((p) => (game.positions[p.id] ?? 0) === index);
  const inJail = (id: string) => Object.hasOwn(game.jail, id);

  // Zoom state for narrow boards; the ring scrolls inside its own viewport and centres the focus square.
  let zoomed = $state(true);
  let viewport = $state<HTMLElement>();
  let ringBox = $state<HTMLElement>();
  // Animation plan for the current snapshot; marks and dice read it. `prev` is deliberately not reactive.
  let plan = $state<AnimationPlan>(EMPTY_PLAN);
  let prev: Game | null = null;
  $effect.pre(() => {
    const next = game;
    plan = planAnimations(prev, next, board.squares.length);
    prev = next;
  });
  const changed = (index: number) => {
    const id = board.squares[index]?.id;
    return plan.squares.find((c) => c.squareId === id);
  };
  const focus = $derived(focusSquare(game, me));

  $effect(() => {
    const index = focus;
    void zoomed;
    if (!viewport || !ringBox || !layout) return;
    const cell = ringBox.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!cell) return;
    const box = ringBox.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const target = centreScroll(
      { x: rect.left - box.left, y: rect.top - box.top, size: rect.width },
      { w: viewport.clientWidth, h: viewport.clientHeight },
      { w: ringBox.offsetWidth, h: ringBox.offsetHeight },
    );
    viewport.scrollTo({ left: target.left, top: target.top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  });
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
        aria-label={inJail(p.id)
          ? `${isolatePlayerName(p.name)} (im Gefängnis)`
          : isolatePlayerName(p.name)}
      ></span>
    {/each}
  </span>
{/snippet}

{#snippet info(index: number)}
  {@const sq = board.squares[index]}
  {@const owner = ownerOf(board, index, game.owners)}
  {#if isOwnable(sq)}
    <span class="price">{formatMoney(sq.price)}</span>
    {@const change = changed(index)}
    {#if owner !== undefined}<span class="owner" class:pop={change?.owner} style:background={colorOf(owner)}></span>{/if}
    {#if sq.kind === "property" && (game.buildings[sq.id] ?? 0) > 0}
      <span class="level" class:pop={change?.level} aria-hidden="true">{game.buildings[sq.id] === 5 ? "H" : game.buildings[sq.id]}</span>
    {/if}
    {#if game.mortgaged.includes(sq.id)}<span class="mortgage" class:fade={change?.mortgage} aria-hidden="true"></span>{/if}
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
    {#key lastRoll.seq}<DiceRoll dice={lastRoll.dice} tumble={plan.dice} />{/key}
    <p class="roll" role="status">{rollText(lastRoll, rollerName, board)}</p>
  {:else}
    <p class="muted">Noch nicht gewürfelt.</p>
  {/if}
{/snippet}

<div class="board">
  {#if layout}
    <div class="zoom-bar">
      <button type="button" class="zoom-toggle" aria-pressed={zoomed} onclick={() => (zoomed = !zoomed)}>
        {zoomed ? "Ganzes Brett" : "Heranzoomen"}
      </button>
      {#if lastRoll}<span class="roll-summary">{rollSummary(lastRoll)}</span>{/if}
    </div>
    <div class="board-viewport" bind:this={viewport}>
      <div class="ring-box" class:zoomed bind:this={ringBox}>
        <div class="ring" class:dense={side >= 11} style:--side={side} aria-label={`Spielbrett ${board.name}`}>
          {#each board.squares as sq, i (sq.id)}
            <div
              class="square {sq.kind}"
              data-index={i}
              style:grid-row={layout[i]!.row}
              style:grid-column={layout[i]!.col}
              aria-label={squareLabel(board, i, game.owners, nameOf, game)}
              role="group"
            >
              {@render band(i)}
              <span class="name">{sq.name}</span>
              <span class="foot">{@render info(i)}</span>
            </div>
          {/each}
          <div class="centre" style:grid-area={`2 / 2 / ${side} / ${side}`}>{@render centre()}</div>
        </div>
        <TokenLayer {layout} {side} {game} players={visible} {colorOf} {plan} />
      </div>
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
</div>

<style>
  .board { container: board / inline-size; width: 100%; max-width: var(--board-size, 52rem); margin-inline: auto; --ring-zoom-width: 44rem; }
  .zoom-bar { display: none; align-items: center; gap: 0.75rem; margin-bottom: 0.4rem; }
  .zoom-toggle { min-height: 2.75rem; min-width: 2.75rem; padding: 0 1rem; touch-action: manipulation; }
  .roll-summary { font-weight: 700; }
  .board-viewport { width: 100%; }
  .ring-box { container: ring / inline-size; width: 100%; position: relative; }
  @container board (max-width: 599px) {
    .zoom-bar { display: flex; }
    .board-viewport { overflow: auto; aspect-ratio: 1; max-height: 60vh; max-height: 60dvh; overscroll-behavior: contain; touch-action: pan-x pan-y; -webkit-overflow-scrolling: touch; }
    .ring-box.zoomed { width: var(--ring-zoom-width); }
  }
  .ring { display: grid; grid-template-columns: repeat(var(--side), minmax(0, 1fr)); grid-template-rows: repeat(var(--side), minmax(0, 1fr)); aspect-ratio: 1; gap: 2px; padding: 2px; background: var(--board-line); width: 100%; box-sizing: border-box; }
  .square { position: relative; display: flex; flex-direction: column; justify-content: flex-start; gap: 0.1rem; padding: 0.2rem 0.3rem 0.5rem; background: var(--board-square); color: var(--board-line); font-size: 0.8rem; min-width: 0; min-height: 0; overflow: hidden; }
  .start { background: var(--board-start); }
  .jail { background: var(--board-jail); }
  .goToJail { background: var(--board-go-to-jail); }
  .card { background: var(--board-card); }
  .ferry { background: var(--board-ferry); }
  .utility { background: var(--board-utility); }
  .tax { background: var(--board-tax); }
  .band { display: block; flex: none; height: 0.4rem; margin: -0.2rem -0.3rem 0; }
  .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.1rem 0.2rem; margin-top: auto; min-width: 0; }
  .name { overflow-wrap: anywhere; hyphens: auto; line-height: 1.1; min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .price { display: flex; flex-wrap: wrap; font-size: 0.7rem; min-width: 0; }
  .owner { position: absolute; left: 0; right: 0; bottom: 0; flex: none; height: 0.4rem; border-top: 1px solid var(--owner-ring); box-sizing: border-box; }
  .level { flex: none; min-width: 1rem; padding: 0 0.2rem; text-align: center; font-size: 0.7rem; font-weight: 700; line-height: 1.2; background: var(--board-square); border: 1px solid var(--board-line); border-radius: 2px; box-sizing: border-box; }
  .mortgage { position: absolute; inset: 0; pointer-events: none; background: repeating-linear-gradient(45deg, transparent 0 5px, var(--board-line) 5px 6px); opacity: 0.45; }
  .pop { animation: k-pop var(--motion-base) var(--ease-out) both; }
  .fade { animation: k-fade-in var(--motion-base) var(--ease-out) both; }
  .dense .square { padding: 0.15rem 0.15rem 0.45rem; }
  .dense .band { margin: -0.15rem -0.2rem 0; }
  .dense .name { font-size: 0.7rem; line-height: 1.1; -webkit-line-clamp: 2; line-clamp: 2; }
  .dense .price { font-size: 0.65rem; }
  .dense .token { width: 0.65rem; height: 0.65rem; }
  .tokens { display: flex; flex-wrap: wrap; gap: 0.2rem; }
  .token { width: 0.9rem; height: 0.9rem; border-radius: 50%; border: 2px solid var(--token-outline); box-sizing: border-box; }
  .token.jailed { border-style: dashed; }
  .token.active { outline: 2px solid var(--token-outline); outline-offset: 1px; }
  .centre { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.5rem; background: var(--panel); text-align: center; min-width: 0; min-height: 0; overflow: hidden; }
  .muted { color: var(--muted); }
  .list ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .list .square { flex-direction: row; min-height: 2.75rem; }
  @container ring (max-width: 599px) {
    .name, .price { display: none; }
    .square, .dense .square { padding: 0.1rem 0.1rem 0.3rem; }
    .foot { justify-content: center; }
    .band, .dense .band { height: 0.3rem; margin: -0.1rem -0.1rem 0; }
    .owner { height: 0.3rem; }
    .level { position: absolute; top: 0.35rem; right: 0.1rem; min-width: 0.8rem; font-size: 0.6rem; padding: 0; }
    .token, .dense .token { width: 0.6rem; height: 0.6rem; border-width: 1px; }
    .list .tokens { gap: 1px; }
    .centre { gap: 0.25rem; padding: 0.25rem; }
    .centre :global(svg) { width: 1.75rem; height: 1.75rem; }
    .centre :global(.dice) { gap: 0.25rem; }
    .roll { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
