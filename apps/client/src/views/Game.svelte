<script lang="ts">
  // The game screen: wires the display components to the view and sends intents. No rule logic here.
  import { getBoard } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import { isolatePlayerName } from "../lib/player-name.js";
  import BoardView from "../components/BoardView.svelte";
  import ActionDock from "../components/ActionDock.svelte";
  import AuctionPanel from "../components/AuctionPanel.svelte";
  import BuyDialog from "../components/BuyDialog.svelte";
  import CardNotice from "../components/CardNotice.svelte";
  import DebtPanel from "../components/DebtPanel.svelte";
  import EventLog from "../components/EventLog.svelte";
  import GameOver from "../components/GameOver.svelte";
  import HostMenu from "../components/HostMenu.svelte";
  import PlayerLegend from "../components/PlayerLegend.svelte";
  import PotDisplay from "../components/PotDisplay.svelte";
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
  const playerName = (id: string) => isolatePlayerName(view.players.find((p) => p.id === id)?.name ?? "?");
  const myTurn = $derived(game.activePlayerId === view.you.playerId);
  const finished = $derived(view.status === "finished");
  let trading = $state(false);
  const winners = $derived(game.winnerIds.map(playerName));
</script>

<main class="game">
  <StatusBar {game} me={view.you.playerId} {myTurn} {finished} {playerName} {colorOf} />
  <div class="stage">
    {#if board}
      <BoardView {board} {game} players={view.players} {colorOf} me={view.you.playerId} />
    {:else}
      <p class="error" role="alert">Unbekanntes Brett.</p>
    {/if}
  </div>
  <div class="side">
    <PlayerLegend {game} {board} players={view.players} me={view.you.playerId} {colorOf}>
      {#snippet menu(id: string)}
        <HostMenu {view} {conn} playerId={id} />
      {/snippet}
    </PlayerLegend>
    <PotDisplay pot={game.pot} />
    {#if board}
      <PropertyPanel {board} {game} me={view.you.playerId} onaction={(action) => conn.sendAction(action)} />
    {/if}
    <EventLog log={game.log} {board} {playerName} />
    <ActionDock
      {game}
      me={view.you.playerId}
      {myTurn}
      {finished}
      onroll={() => conn.sendAction({ type: "rollDice" })}
      onendturn={() => conn.sendAction({ type: "endTurn" })}
      onpayjail={() => conn.sendAction({ type: "payJailFee" })}
      onusejailcard={() => conn.sendAction({ type: "useJailCard" })}
    >
      {#if conn.notice}<p class="error notice" role="alert">{conn.notice}</p>{/if}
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
      <CardNotice {game} {board} {playerName} />
      <DebtPanel
        {game}
        {playerName}
        onpay={() => conn.sendAction({ type: "payDebt" })}
        onbankrupt={() => conn.sendAction({ type: "declareBankruptcy" })}
      />
    </ActionDock>
  </div>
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
</main>

<style>
  /* Portrait or narrow: one column; the wrappers vanish so the dock is the last child of main. */
  .game {
    --status-h: 3.5rem;
    --board-size: 52rem;
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }
  .stage,
  .side {
    display: contents;
  }
  .notice {
    margin: 0;
  }
  @media (orientation: landscape) and (min-width: 640px) {
    .game {
      --board-size: min(52rem, calc(100dvh - var(--status-h) - 1rem));
      display: grid;
      grid-template-columns: var(--board-size) minmax(16rem, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 0.75rem;
      align-items: start;
      min-height: 0;
    }
    .game > :global(.status) {
      grid-column: 1 / -1;
    }
    .stage {
      display: block;
      position: sticky;
      top: var(--status-h);
      padding-top: 0.5rem;
    }
    .side {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      position: sticky;
      top: var(--status-h);
      max-height: calc(100dvh - var(--status-h));
      overflow-y: auto;
    }
  }
</style>
