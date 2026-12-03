<script lang="ts">
  // Modal for composing an offer. Own overlay with a focus trap; Escape cancels. The server checks everything.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { ActionMessage, GameViewMessage } from "@kapitalist/shared";
  import { TRADE_LABELS, buildProposal, parseTradeMoney } from "../lib/trade-text.js";
  import TradePartnerPicker from "./TradePartnerPicker.svelte";
  import TradeSideEditor from "./TradeSideEditor.svelte";

  let {
    board,
    game,
    me,
    playerName,
    onsend,
    onclose,
  }: {
    board: BoardDefinition;
    game: GameViewMessage;
    me: string;
    playerName: (id: string) => string;
    onsend: (action: ActionMessage) => void;
    onclose: () => void;
  } = $props();

  let box = $state<HTMLDivElement>();
  let partnerId = $state<string | null>(null);
  let offerSquares = $state<string[]>([]);
  let offerMoney = $state("");
  let offerCards = $state(0);
  let requestSquares = $state<string[]>([]);
  let requestMoney = $state("");
  let requestCards = $state(0);

  const offerAmount = $derived(parseTradeMoney(offerMoney));
  const requestAmount = $derived(parseTradeMoney(requestMoney));
  const canSend = $derived(offerAmount !== null && requestAmount !== null);

  $effect(() => {
    if (game.allowed.proposeTrade.length === 0) onclose();
  });
  $effect(() => {
    box?.querySelector<HTMLElement>("button")?.focus();
  });

  function send() {
    if (partnerId === null || offerAmount === null || requestAmount === null) return;
    onsend(
      buildProposal(
        partnerId,
        { money: offerAmount, squares: offerSquares, jailCards: offerCards },
        { money: requestAmount, squares: requestSquares, jailCards: requestCards },
        board,
      ),
    );
    onclose();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onclose();
      return;
    }
    if (e.key !== "Tab" || !box) return;
    const items = [...box.querySelectorAll<HTMLElement>("button:not([disabled]), input")];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    } else if (!box.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="overlay">
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Handeln" bind:this={box}>
    {#if partnerId === null}
      <TradePartnerPicker partnerIds={game.allowed.proposeTrade} {playerName} onpick={(id) => (partnerId = id)} />
    {:else}
      <h2>Handel mit {playerName(partnerId)}</h2>
      <TradeSideEditor
        title="Du gibst"
        {board}
        {game}
        ownerId={me}
        bind:squares={offerSquares}
        bind:moneyText={offerMoney}
        bind:jailCards={offerCards}
      />
      <TradeSideEditor
        title="Du möchtest"
        {board}
        {game}
        ownerId={partnerId}
        bind:squares={requestSquares}
        bind:moneyText={requestMoney}
        bind:jailCards={requestCards}
      />
    {/if}
    <div class="actions">
      <button class="secondary" onclick={onclose}>Abbrechen</button>
      {#if partnerId !== null}
        <button disabled={!canSend} onclick={send}>{TRADE_LABELS.send}</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.6);
    padding: max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right))
      max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
  }
  .dialog {
    width: min(34rem, 100%);
    max-height: 100%;
    overflow-y: auto;
    padding: 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
  }
  .actions button {
    min-height: var(--tap);
    touch-action: manipulation;
  }
</style>
