<script lang="ts">
  // Running auction. Buttons are enabled by `game.allowed`; amounts and own money come from the view.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { GameViewMessage } from "@kapitalist/shared";
  import {
    auctionReason,
    auctionStartSequence,
    auctionTitle,
    auctionTurnText,
    highBidText,
    minBidLabel,
    parseBid,
    queuedText,
    quickBids,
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
  const quick = $derived(auction ? quickBids(auction.minBid, game.money[me] ?? 0) : []);
  let lastAuctionStartSeq: number | null = null;
  let lastAuctionId: string | null = null;

  $effect(() => {
    lastAuctionStartSeq = auctionStartSequence(game.log, lastAuctionStartSeq);
    const auctionId = auction
      ? `${auction.square}:${lastAuctionStartSeq ?? "missing"}`
      : null;
    if (auctionId !== lastAuctionId) {
      input = "";
      lastAuctionId = auctionId;
    }
  });

  function submitBid(amount: number) {
    input = "";
    onbid(amount);
  }
</script>

{#if auction}
  <section class="auction" aria-label="Auktion">
    <h2>{auctionTitle(squareName(board, auction.square), auctionReason(game.log))}</h2>
    <p class="high">
      {highBidText(auction.highBid, auction.highBidderId === null ? null : playerName(auction.highBidderId))}
    </p>
    <p class="hint">
      {auctionTurnText(playerName(auction.bidderId), auction.bidderId === me)}
      {#if auction.passedIds.length > 0}· Gepasst: {auction.passedIds.map(playerName).join(", ")}{/if}
      {#if queuedText(game.auctionQueue.length)}· {queuedText(game.auctionQueue.length)}{/if}
    </p>
    {#if game.allowed.bid || game.allowed.passAuction}
      <div class="quick">
        <button disabled={!game.allowed.bid} onclick={() => submitBid(auction.minBid)}>
          {minBidLabel(auction.minBid)}
        </button>
        {#each quick as q (q.step)}
          <button disabled={!game.allowed.bid || !q.affordable} onclick={() => submitBid(q.amount)}>+{q.step}</button>
        {/each}
      </div>
      <form
        class="bidrow"
        onsubmit={(e) => {
          e.preventDefault();
          if (typed !== null) submitBid(typed);
        }}
      >
        <input
          type="text"
          inputmode="numeric"
          enterkeyhint="send"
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
    animation: k-slide-up var(--motion-base) var(--ease-out) both;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 0.5rem 0.7rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  h2 {
    margin: 0 0 0.15rem;
    font-size: 1rem;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0.1rem 0;
  }
  .high {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .hint {
    font-size: 0.8rem;
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .quick,
  .bidrow {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  .quick button {
    flex: 1 1 0;
    min-width: 0;
    padding-inline: 0.3rem;
    font-size: 0.85rem;
    white-space: nowrap;
  }
  .quick button:first-child {
    flex: 2 1 0;
  }
  .bidrow button {
    flex: none;
  }
  .quick button,
  .bidrow button,
  input {
    min-height: var(--tap);
    touch-action: manipulation;
  }
  input {
    flex: 1 1 5rem;
    min-width: 5rem;
    box-sizing: border-box;
    padding: 0 0.6rem;
    font-size: 1rem;
    scroll-margin-bottom: 1rem;
  }
</style>
