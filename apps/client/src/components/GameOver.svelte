<script lang="ts">
  // The end of the game: the winners and, for the host, the way back to the lobby.
  import { winnersText } from "../lib/game-text.js";

  let {
    winners,
    canBack,
    onback,
  }: {
    /** Names of the winners. */
    winners: string[];
    canBack: boolean;
    onback: () => void;
  } = $props();
</script>

<div class="winner" role="status">{winnersText(winners)}</div>
<section class="after" aria-label="Nach dem Spiel">
  {#if canBack}
    <p class="muted">Alle kommen zurück in die Lobby und bleiben eingetragen.</p>
    <button onclick={onback}>Zurück zur Lobby</button>
  {:else}
    <p class="muted" role="status">Warte auf den Host …</p>
  {/if}
</section>

<style>
  .after {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.6rem 1rem;
  }
  .after p {
    margin: 0;
  }
  .after button {
    min-height: var(--tap);
  }
  .winner {
    padding: 0.8rem 1rem;
    background: var(--accent);
    color: var(--bg);
    font-weight: 800;
    text-align: center;
  }
  .muted {
    color: var(--muted);
  }
</style>
