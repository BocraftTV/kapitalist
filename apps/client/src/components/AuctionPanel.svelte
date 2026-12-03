<script lang="ts">
  // Running auction. Buttons are enabled only by `game.allowed`; amounts come from the view.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import {
    auctionReason,
    auctionTitle,
    auctionTurnText,
    highBidText,
    minBidLabel,
    parseBid,
    queuedText,
  } from "../lib/auction-text.js";
  import { squareName } from "../lib/game-text.js";

  let {
    board,
    game,
    me,
    playerName,
    onbid,
    onpass,
  }: {
    board: BoardDefinition;
    game: GameViewMessage;
    me: string;
    playerName: (id: string) => string;
    onbid: (amount: number) => void;
    onpass: () => void;
  } = $props();

  const auction = $derived(game.auction);
  let input = $state("");
  const typed = $derived(parseBid(input));
</script>

{#if auction}
  <section class="auction" aria-label="Auktion">
    <h2>{auctionTitle(squareName(board, auction.square), auctionReason(game.log))}</h2>
    <p>{highBidText(auction.highBid, auction.highBidderId === null ? null : playerName(auction.highBidderId))}</p>
    <p>{auctionTurnText(playerName(auction.bidderId), auction.bidderId === me)}</p>
    {#if auction.passedIds.length > 0}
      <p class="hint">Gepasst: {auction.passedIds.map(playerName).join(", ")}</p>
    {/if}
    {#if queuedText(game.auctionQueue.length)}<p class="hint">{queuedText(game.auctionQueue.length)}</p>{/if}
    {#if game.allowed.bid || game.allowed.passAuction}
      <div class="buttons">
        <button disabled={!game.allowed.bid} onclick={() => onbid(auction.minBid)}>
          {minBidLabel(auction.minBid)}
        </button>
        <button disabled={!game.allowed.bid} onclick={() => onbid(auction.minBid + 50)}>+50</button>
        <button disabled={!game.allowed.bid} onclick={() => onbid(auction.minBid + 100)}>+100</button>
      </div>
      <form
        class="buttons"
        onsubmit={(e) => {
          e.preventDefault();
          if (typed !== null) onbid(typed);
        }}
      >
        <input
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          aria-label="Gebot"
          placeholder="Gebot"
          bind:value={input}
        />
        <button type="submit" disabled={!game.allowed.bid || typed === null}>Bieten</button>
        <button type="button" class="secondary" disabled={!game.allowed.passAuction} onclick={onpass}>
          Passen
        </button>
      </form>
    {/if}
  </section>
{/if}

<style>
  .auction {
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
  p {
    margin: 0.2rem 0;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .buttons button,
  input {
    min-height: var(--tap);
  }
  input {
    width: 8rem;
    padding: 0 0.6rem;
    font-size: 1rem;
  }
</style>
