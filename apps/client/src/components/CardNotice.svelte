<script lang="ts">
  // The newest card drawn in the current turn: deck name, card text, effect. Texts come from board data only.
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

  const drawn = $derived.by(() => {
    for (let i = game.log.length - 1; i >= 0; i--) {
      const event = game.log[i]!.event;
      if (event.type === "turnStarted") return null;
      if (event.type === "cardDrawn") return event;
    }
    return null;
  });
  const deckName = $derived(
    drawn ? (board?.squares.find((s) => s.kind === "card" && s.deckId === drawn.deckId)?.name ?? "Karte") : "",
  );
  const text = $derived(drawn ? getCardText(game.boardId, drawn.cardId) : undefined);
</script>

{#if drawn}
  <section class="card" aria-label="Gezogene Karte">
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
