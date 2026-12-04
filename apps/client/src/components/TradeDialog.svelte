<script lang="ts">
  // Modal for composing an offer. Shown in a Sheet (focus trap, Escape cancels). The server checks everything.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { ActionMessage, GameViewMessage } from "@kapitalist/shared";
  import { TRADE_LABELS, buildProposal, parseTradeMoney } from "../lib/trade-text.js";
  import Sheet from "./Sheet.svelte";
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
</script>

<Sheet label="Handeln" {onclose}>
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
  {#snippet footer()}
    <button class="secondary" onclick={onclose}>Abbrechen</button>
    {#if partnerId !== null}
      <button disabled={!canSend} onclick={send}>{TRADE_LABELS.send}</button>
    {/if}
  {/snippet}
</Sheet>

<style>
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
</style>
