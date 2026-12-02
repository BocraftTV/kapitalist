<script lang="ts">
  // The player list next to the board: color, name, presence, host, removed and the current square.
  import type { Snippet } from "svelte";

  interface LegendPlayer {
    id: string;
    name: string;
    isHost: boolean;
    connected: boolean;
    removed: boolean;
  }

  let {
    playerOrder,
    players,
    me,
    activePlayerId,
    squareOf,
    colorOf,
    menu,
  }: {
    playerOrder: string[];
    players: LegendPlayer[];
    me: string;
    activePlayerId: string;
    /** Name of the square a player stands on. */
    squareOf: (id: string) => string;
    colorOf: (id: string) => string;
    menu?: Snippet<[string]>;
  } = $props();
</script>

<ul class="legend">
  {#each playerOrder as id (id)}
    {@const p = players.find((x) => x.id === id)}
    <li class:active={id === activePlayerId} class:out={p?.removed}>
      <span class="swatch" style:background={colorOf(id)}></span>
      <span>{p?.name ?? "?"}{id === me ? " (du)" : ""}</span>
      <span class="presence" class:online={p?.connected} aria-hidden="true">{p?.connected ? "●" : "○"}</span>
      <span class="sr">{p?.connected ? "verbunden" : "getrennt"}</span>
      {#if p?.isHost}<span class="tag">Host</span>{/if}
      {#if p?.removed}<span class="tag">entfernt</span>{/if}
      <span class="tag">{squareOf(id)}</span>
      {@render menu?.(id)}
    </li>
  {/each}
</ul>

<style>
  .legend {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0;
    padding: 0.6rem 1rem 1rem;
  }
  .legend li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    min-height: 2.75rem;
    padding: 0.2rem 0.7rem;
    background: var(--panel);
    border: 1px solid transparent;
    border-radius: 1.4rem;
  }
  .legend li > span {
    white-space: nowrap;
  }
  .legend li.active {
    border-color: var(--accent);
  }
  .legend li.out {
    opacity: 0.55;
    text-decoration: line-through;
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

  @media (orientation: landscape) {
    .legend {
      flex-direction: column;
      flex-wrap: nowrap;
      width: 14rem;
      padding: 0.8rem 1rem;
    }
  }
</style>
