<script lang="ts">
  // The room was ended because the stored game could not be loaded. The host can return to the lobby.
  import type { RoomView } from "@kapitalist/shared";
  import type { GameConnection } from "../lib/connection.svelte.js";
  import { backToLobbyMessage } from "../lib/host.js";

  let { view, conn }: { view: RoomView; conn: GameConnection } = $props();
</script>

<main class="ended">
  <h1>Partie beendet</h1>
  <p role="status">Diese Partie stammt aus einer anderen Version und wurde beendet.</p>
  {#if view.you.isHost}
    <button onclick={() => conn.sendHost(backToLobbyMessage())}>Zurück zur Lobby</button>
  {:else}
    <p class="muted">Warte auf den Host …</p>
  {/if}
  {#if conn.notice}<p class="error" role="alert">{conn.notice}</p>{/if}
</main>

<style>
  .ended {
    max-width: 30rem;
    margin: 0 auto;
    padding: 2rem 1rem;
    text-align: center;
  }
  .muted {
    color: var(--muted);
  }
</style>
