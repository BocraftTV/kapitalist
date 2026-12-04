<script lang="ts">
  // The newest card drawn in the current turn: deck name, card text, effect. Texts come from board data only.
  import { untrack } from "svelte";
  import { getCardText, type BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { cardEffectText } from "../lib/event-text.js";

  let {
    game,
    board,
    playerName,
  }: {
    game: GameViewMessage;
    board: BoardDefinition | undefined;
    playerName: (id: string) => string;
  } = $props();

  const drawnEntry = $derived.by(() => {
    for (let i = game.log.length - 1; i >= 0; i--) {
      const entry = game.log[i]!;
      if (entry.event.type === "turnStarted") return null;
      if (entry.event.type === "cardDrawn") return { seq: entry.seq, event: entry.event };
    }
    return null;
  });
  const drawn = $derived(drawnEntry?.event ?? null);
  // Flip only for a card drawn after mount; a card already shown at mount appears without animation.
  const seqAtMount = untrack(() => drawnEntry?.seq ?? null);
  const flip = $derived(drawnEntry !== null && drawnEntry.seq !== seqAtMount);
  const deckName = $derived(
    drawn ? (board?.squares.find((s) => s.kind === "card" && s.deckId === drawn.deckId)?.name ?? "Karte") : "",
  );
  const text = $derived(drawn ? getCardText(game.boardId, drawn.cardId) : undefined);
</script>

{#if drawn}
  <section class="card" class:flip aria-label="Gezogene Karte">
    <h3>{deckName} · {playerName(drawn.playerId)}</h3>
    {#if text}<p class="text">{text}</p>{/if}
    <p class="effect">{cardEffectText(drawn.effect, board)}</p>
  </section>
{/if}

<style>
  .card {
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 0.4rem 0.7rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .card.flip {
    animation: k-flip var(--motion-base) var(--ease-out) both;
  }
  h3 {
    margin: 0 0 0.1rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  p {
    margin: 0;
  }
  .text {
    font-style: italic;
  }
  .effect {
    margin-top: 0.15rem;
    font-weight: 600;
  }
</style>
