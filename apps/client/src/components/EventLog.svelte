<script lang="ts">
  // The last events, newest first. Display only.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { eventText } from "../lib/event-text.js";

  let {
    log,
    board,
    playerName,
  }: {
    log: GameViewMessage["log"];
    board: BoardDefinition | undefined;
    playerName: (id: string) => string;
  } = $props();

  const MAX_LINES = 8;
  const lines = $derived(
    [...log]
      .map((e, index, entries) => ({
        seq: e.seq,
        text: eventText(
          e.event,
          { name: playerName, board },
          entries.slice(index + 1).map((next) => next.event),
        ),
      }))
      .reverse()
      .filter((l): l is { seq: number; text: string } => l.text !== null)
      .slice(0, MAX_LINES),
  );
</script>

<section class="log" role="log" aria-live="polite" aria-label="Spielverlauf">
  <h2>Verlauf</h2>
  <ol>
    {#each lines as l (l.seq)}
      <li>{l.text}</li>
    {/each}
  </ol>
</section>

<style>
  .log {
    background: var(--panel);
    padding: 0.5rem 0.75rem;
    margin: 0.5rem 0.75rem;
    border-radius: 10px;
  }
  h2 {
    font-size: 0.9rem;
    margin: 0 0 0.25rem;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.2rem;
    font-size: 0.85rem;
  }
  li:first-child {
    font-weight: 600;
  }
</style>
