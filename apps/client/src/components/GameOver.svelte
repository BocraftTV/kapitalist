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

<section class="over" aria-label="Spielende">
  <div class="winner" role="status">{winnersText(winners)}</div>
  {#if canBack}
    <p class="muted">Alle kommen zurück in die Lobby und bleiben eingetragen.</p>
    <button onclick={onback}>Zurück zur Lobby</button>
  {:else}
    <p class="muted" role="status">Warte auf den Host …</p>
  {/if}
</section>

<style>
  .over {
    animation: k-slide-up var(--motion-base) var(--ease-out) both;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 100%;
  }
  .over p {
    margin: 0;
  }
  .over button {
    min-height: var(--tap);
  }
  .winner {
    padding: 0.6rem 0.8rem;
    background: var(--accent);
    color: var(--bg);
    border-radius: 10px;
    font-weight: 800;
    text-align: center;
  }
  .muted {
    color: var(--muted);
  }
</style>
