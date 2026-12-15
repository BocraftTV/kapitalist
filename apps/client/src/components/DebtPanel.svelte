<script lang="ts">
  // Debts: the current debtor can pay or declare bankruptcy (even when not on turn); everyone else sees the queue.
  import type { RoomView } from "@kapitalist/shared";
  import { debtText } from "../lib/estate-text.js";
  import ConfirmDialog from "./ConfirmDialog.svelte";

  type Game = NonNullable<RoomView["game"]>;
  let {
    game,
    playerName,
    onpay,
    onbankrupt,
  }: {
    game: Game;
    playerName: (id: string) => string;
    onpay: () => void;
    onbankrupt: () => void;
  } = $props();

  let confirming = $state(false);
  const current = $derived(game.debts[0]);
  const canAct = $derived(game.allowed.payDebt || game.allowed.declareBankruptcy);

  $effect(() => {
    if (confirming && !game.allowed.declareBankruptcy) confirming = false;
  });
</script>

{#if current}
  <section class="debts" aria-label="Schulden">
    {#if canAct}
      <p class="mine">{debtText(current, playerName)}</p>
      <div class="actions">
        <button disabled={!game.allowed.payDebt} onclick={onpay}>Schulden bezahlen</button>
        <button class="secondary" disabled={!game.allowed.declareBankruptcy} onclick={() => (confirming = true)}>
          Bankrott erklären
        </button>
      </div>
    {/if}
    <ul>
      {#each canAct ? game.debts.slice(1) : game.debts as debt (debt.debtorId)}
        <li>{debtText(debt, playerName)}</li>
      {/each}
    </ul>
  </section>
  {#if confirming}
    <ConfirmDialog
      text="Wirklich Bankrott erklären? Du scheidest aus; Geld und Grundstücke gehen an die Gläubiger oder werden versteigert."
      confirmLabel="Bankrott erklären"
      onconfirm={() => {
        confirming = false;
        onbankrupt();
      }}
      oncancel={() => (confirming = false)}
    />
  {/if}
{/if}

<style>
  .debts {
    animation: k-slide-up var(--motion-base) var(--ease-out) both;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 0.5rem 0.7rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .mine {
    margin: 0 0 0.4rem;
    font-weight: 600;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
  .actions button {
    flex: 1 1 0;
    min-width: 0;
    min-height: var(--tap);
    touch-action: manipulation;
  }
  ul {
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
  }
  ul:empty {
    display: none;
  }
</style>
