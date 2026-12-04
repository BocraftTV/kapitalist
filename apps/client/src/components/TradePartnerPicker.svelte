<script lang="ts">
  // Partner choice: one button per ID in `allowed.proposeTrade`.
  let {
    partnerIds,
    playerName,
    onpick,
  }: { partnerIds: string[]; playerName: (id: string) => string; onpick: (id: string) => void } = $props();
</script>

<div class="picker">
  <p>Mit wem möchtest du handeln?</p>
  <div class="buttons">
    {#each partnerIds as id (id)}
      <button onclick={() => onpick(id)}>{playerName(id)}</button>
    {/each}
  </div>
</div>

<style>
  p {
    margin: 0 0 0.6rem;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  @media (min-width: 640px) {
    button {
      flex: 0 1 auto;
    }
  }
  button {
    flex: 1 1 100%;
    min-height: var(--tap);
    touch-action: manipulation;
  }
</style>
