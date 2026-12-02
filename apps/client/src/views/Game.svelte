<script lang="ts">
  // The game screen: wires the display components to the view and sends intents. No rule logic here.
  import { getBoard } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import BoardView from "../components/BoardView.svelte";
  import GameOver from "../components/GameOver.svelte";
  import HostMenu from "../components/HostMenu.svelte";
  import PlayerLegend from "../components/PlayerLegend.svelte";
  import StatusBar from "../components/StatusBar.svelte";
  import { seatColor } from "../lib/colors.js";
  import type { GameConnection } from "../lib/connection.svelte.js";
  import { squareName } from "../lib/game-text.js";
  import { backToLobbyMessage, canBackToLobby } from "../lib/host.js";

  type Game = NonNullable<RoomView["game"]>;
  let { view, game, conn }: { view: RoomView; game: Game; conn: GameConnection } = $props();

  const board = $derived(getBoard(game.boardId));
  const colorOf = (id: string) => seatColor(id, view.players);
  const playerName = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  const myTurn = $derived(game.activePlayerId === view.you.playerId);
  const finished = $derived(view.status === "finished");
  const winners = $derived(game.winnerIds.map(playerName));
  const squareOf = (id: string) =>
    board ? squareName(board, game.positions[id] ?? 0) : `Feld ${game.positions[id] ?? 0}`;
</script>

<main class="game">
  <StatusBar
    {game}
    {myTurn}
    {playerName}
    {colorOf}
    onroll={() => conn.sendAction({ type: "rollDice" })}
    onendturn={() => conn.sendAction({ type: "endTurn" })}
  />
  {#if finished}
    <GameOver
      {winners}
      canBack={canBackToLobby(view)}
      onback={() => conn.sendHost(backToLobbyMessage())}
    />
  {/if}
  {#if conn.notice}<p class="error" role="alert">{conn.notice}</p>{/if}
  <div class="layout">
    {#if board}
      <BoardView
        {board}
        positions={game.positions}
        players={view.players}
        activePlayerId={game.activePlayerId}
        lastRoll={game.lastRoll}
        {colorOf}
      />
    {:else}
      <p class="error" role="alert">Unbekanntes Brett.</p>
    {/if}
    <PlayerLegend
      playerOrder={game.playerOrder}
      players={view.players}
      me={view.you.playerId}
      activePlayerId={game.activePlayerId}
      {squareOf}
      {colorOf}
    >
      {#snippet menu(id: string)}
        <HostMenu {view} {conn} playerId={id} />
      {/snippet}
    </PlayerLegend>
  </div>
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
