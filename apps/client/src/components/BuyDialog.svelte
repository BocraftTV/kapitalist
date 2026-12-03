<script lang="ts">
  // Inline purchase offer panel. Enabled only by `game.allowed`; amounts come from view and board data.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import { declineHint } from "../lib/auction-text.js";
  import { offerText, squareName } from "../lib/game-text.js";
  import { formatMoney } from "../lib/money.js";
  import { ferryRentText, utilityRentText } from "../lib/square-text.js";

  let {
    board,
    game,
    me,
    playerName,
    onbuy,
    ondecline,
  }: {
    board: BoardDefinition;
    game: GameViewMessage;
    me: string;
    playerName: string;
    onbuy: () => void;
    ondecline: () => void;
  } = $props();

  const square = $derived(game.offerSquare === null ? undefined : board.squares[game.offerSquare]);
  const property = $derived(square?.kind === "property" ? square : undefined);
  const groupName = $derived(board.groups.find((g) => g.id === property?.groupId)?.name ?? "");
  const other = $derived(square?.kind === "ferry" || square?.kind === "utility" ? square : undefined);
  const mine = $derived(game.allowed.declineProperty);
  const label = $derived(game.offerSquare === null ? "" : squareName(board, game.offerSquare));
</script>

{#if game.offerSquare !== null}
  <section class="offer" aria-label="Kaufangebot">
    {#if mine && (property || other)}
      {@const offer = property ?? other!}
      <h2>{offer.name}</h2>
      <p class="facts">
        {#if property}
          {groupName} · Preis {formatMoney(property.price)} · Grundmiete {formatMoney(property.rent)}
        {:else if other?.kind === "ferry"}
          Fähranleger · Preis {formatMoney(other.price)} · {ferryRentText(game.ferryRents)}
        {:else if other}
          Werk · Preis {formatMoney(other.price)} · {utilityRentText(game.utilityMultipliers)}
        {/if}
        · Du hast {formatMoney(game.money[me] ?? 0)}
      </p>
      <div class="buttons">
        <button disabled={!game.allowed.buyProperty} onclick={onbuy}>
          Kaufen für {formatMoney(offer.price)}
        </button>
        <button class="secondary" onclick={ondecline}>Ablehnen</button>
      </div>
      {#if !game.allowed.buyProperty}<p class="hint">Nicht genug Geld</p>{/if}
      <p class="hint">{declineHint()}</p>
    {:else}
      <p>{offerText(playerName, label, false)}</p>
    {/if}
  </section>
{/if}

<style>
  .offer {
    margin: 0.6rem 1rem;
    padding: 0.7rem 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  .facts,
  .hint {
    margin: 0.2rem 0 0.6rem;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .buttons button {
    min-height: var(--tap);
  }
</style>
