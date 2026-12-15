<script lang="ts">
  // The player panel next to the board: name, presence, tags, balance, square and owned properties.
  import type { Snippet } from "svelte";
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import { groupColor } from "../boards/styles.js";
  import { squareName } from "../lib/game-text.js";
  import { playerStatus } from "../lib/host.js";
  import MoneyCounter from "./MoneyCounter.svelte";
  import { jailText, ownedSquares, propertyCountText } from "../lib/player-text.js";

  type Game = NonNullable<RoomView["game"]>;

  interface LegendPlayer {
    id: string;
    name: string;
    isHost: boolean;
    connected: boolean;
    removed: boolean;
  }

  let {
    game,
    board,
    players,
    me,
    colorOf,
    menu,
  }: {
    game: Game;
    board: BoardDefinition | undefined;
    players: LegendPlayer[];
    me: string;
    colorOf: (id: string) => string;
    menu?: Snippet<[string]>;
  } = $props();
</script>

<ul class="legend">
  {#each game.playerOrder as id (id)}
    {@const p = players.find((x) => x.id === id)}
    {@const status = playerStatus(game, id)}
    {@const jail = jailText(game.jail[id])}
    {@const owned = board ? ownedSquares(board, game.owners, id) : []}
    <li class:active={id === game.activePlayerId} class:out={status !== "active"}>
      <div class="row">
        <span class="swatch" style:background={colorOf(id)}></span>
        <span class="name"><bdi>{p?.name ?? "?"}</bdi>{id === me ? " (du)" : ""}</span>
        <span class="presence" class:online={p?.connected} aria-hidden="true">{p?.connected ? "●" : "○"}</span>
        <span class="sr">{p?.connected ? "verbunden" : "getrennt"}</span>
        {#if p?.isHost}<span class="tag">Host</span>{/if}
        {#if status === "removed"}<span class="tag">entfernt</span>{/if}
        {#if status === "bankrupt"}<span class="tag">bankrott</span>{/if}
        {@render menu?.(id)}
      </div>
      <div class="row">
        <span class="money"><MoneyCounter value={game.money[id] ?? 0} /></span>
        <span class="tag">{board ? squareName(board, game.positions[id] ?? 0) : `Feld ${game.positions[id] ?? 0}`}</span>
        {#if jail}<span class="tag jail">{jail}</span>{/if}
      </div>
      {#if owned.length > 0}
        <details>
          <summary>{propertyCountText(owned.length)}</summary>
          <ul class="owned">
            {#each owned as sq (sq.index)}
              <li>
                <span class="group" style:background={sq.groupId === null ? undefined : groupColor(game.boardId, sq.groupId)}></span>
                {sq.name}
              </li>
            {/each}
          </ul>
        </details>
      {:else}
        <span class="tag">{propertyCountText(0)}</span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .legend {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.4rem;
    margin: 0;
    padding: 0.4rem 0.7rem;
  }
  .legend > li {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
    padding: 0.25rem 0.5rem;
    background: var(--panel);
    border: 1px solid transparent;
    border-radius: 0.75rem;
    font-size: 0.9rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
  }
  .row > span {
    white-space: nowrap;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .legend > li.active {
    border-color: var(--accent);
  }
  .legend > li.out .name {
    opacity: 0.55;
    text-decoration: line-through;
  }
  .money {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .jail {
    color: var(--danger, var(--muted));
  }
  summary {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
    font-size: 0.8rem;
    color: var(--muted);
    cursor: pointer;
    touch-action: manipulation;
  }
  .owned {
    list-style: none;
    margin: 0;
    padding: 0 0 0.3rem;
    font-size: 0.85rem;
  }
  .owned li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.15rem 0;
  }
  .group {
    display: inline-block;
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 2px;
    flex: none;
    border: 1px solid var(--muted);
  }
  .swatch {
    display: inline-block;
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    flex: none;
  }
  .tag {
    font-size: 0.8rem;
    color: var(--muted);
  }
  .presence {
    color: var(--muted);
  }
  .presence.online {
    color: var(--ok);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @media (orientation: landscape) and (min-width: 640px) {
    .legend {
      display: flex;
      flex-direction: column;
      flex-wrap: nowrap;
      width: auto;
      padding: 0.6rem 0.7rem;
    }
  }
</style>
