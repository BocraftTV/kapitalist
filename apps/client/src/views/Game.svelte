<script lang="ts">
  // The game screen: wires the display components to the view and sends intents. No rule logic here.
  import { getBoard } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import BoardView from "../components/BoardView.svelte";
  import AuctionPanel from "../components/AuctionPanel.svelte";
  import BuyDialog from "../components/BuyDialog.svelte";
  import CardNotice from "../components/CardNotice.svelte";
  import DebtPanel from "../components/DebtPanel.svelte";
  import EventLog from "../components/EventLog.svelte";
  import GameOver from "../components/GameOver.svelte";
  import HostMenu from "../components/HostMenu.svelte";
  import PlayerLegend from "../components/PlayerLegend.svelte";
  import PropertyPanel from "../components/PropertyPanel.svelte";
  import StatusBar from "../components/StatusBar.svelte";
  import TradeDialog from "../components/TradeDialog.svelte";
  import TradeOfferPanel from "../components/TradeOfferPanel.svelte";
  import { seatColor } from "../lib/colors.js";
  import type { GameConnection } from "../lib/connection.svelte.js";
  import { backToLobbyMessage, canBackToLobby } from "../lib/host.js";

  type Game = NonNullable<RoomView["game"]>;
  let { view, game, conn }: { view: RoomView; game: Game; conn: GameConnection } = $props();

  const board = $derived(getBoard(game.boardId));
  const colorOf = (id: string) => seatColor(id, view.players);
  const playerName = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  const myTurn = $derived(game.activePlayerId === view.you.playerId);
  const finished = $derived(view.status === "finished");
  let trading = $state(false);
  const winners = $derived(game.winnerIds.map(playerName));
</script>

<main class="game">
  <StatusBar
    {game}
    me={view.you.playerId}
    {myTurn}
    {playerName}
    {colorOf}
    onroll={() => conn.sendAction({ type: "rollDice" })}
    onendturn={() => conn.sendAction({ type: "endTurn" })}
    onpayjail={() => conn.sendAction({ type: "payJailFee" })}
    onusejailcard={() => conn.sendAction({ type: "useJailCard" })}
  />
  {#if finished}
    <GameOver
      {winners}
      canBack={canBackToLobby(view)}
      onback={() => conn.sendHost(backToLobbyMessage())}
    />
  {/if}
  {#if board}
    <BuyDialog
      {board}
      {game}
      me={view.you.playerId}
      playerName={playerName(game.activePlayerId)}
      onbuy={() => conn.sendAction({ type: "buyProperty" })}
      ondecline={() => conn.sendAction({ type: "declineProperty" })}
    />
  {/if}
  {#if board}
    <AuctionPanel
      {board}
      {game}
      me={view.you.playerId}
      {playerName}
      onbid={(amount) => conn.sendAction({ type: "bid", amount })}
      onpass={() => conn.sendAction({ type: "passAuction" })}
    />
  {/if}
  <TradeOfferPanel
    {board}
    {game}
    me={view.you.playerId}
    {playerName}
    onstart={() => (trading = true)}
    onaccept={(tradeId) => conn.sendAction({ type: "acceptTrade", tradeId })}
    ondecline={(tradeId) => conn.sendAction({ type: "declineTrade", tradeId })}
    onwithdraw={() => conn.sendAction({ type: "withdrawTrade" })}
  />
  {#if trading && board}
    <TradeDialog
      {board}
      {game}
      me={view.you.playerId}
      {playerName}
      onsend={(action) => conn.sendAction(action)}
      onclose={() => (trading = false)}
    />
  {/if}
  <CardNotice {game} {board} {playerName} />
  <DebtPanel
    {game}
    {playerName}
    onpay={() => conn.sendAction({ type: "payDebt" })}
    onbankrupt={() => conn.sendAction({ type: "declareBankruptcy" })}
  />
  {#if conn.notice}<p class="error" role="alert">{conn.notice}</p>{/if}
  <div class="layout">
    {#if board}
      <BoardView
        {board}
        {game}
        players={view.players}
        {colorOf}
      />
    {:else}
      <p class="error" role="alert">Unbekanntes Brett.</p>
    {/if}
    <PlayerLegend
      {game}
      {board}
      players={view.players}
      me={view.you.playerId}
      {colorOf}
    >
      {#snippet menu(id: string)}
        <HostMenu {view} {conn} playerId={id} />
      {/snippet}
    </PlayerLegend>
  </div>
  {#if board}
    <PropertyPanel {board} {game} me={view.you.playerId} onaction={(action) => conn.sendAction(action)} />
  {/if}
  <EventLog log={game.log} {board} {playerName} />
</main>

<style>
  .game {
    padding-bottom: env(safe-area-inset-bottom);
  }
  .layout {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    padding: 0.6rem 1rem;
  }
</style>
