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
      text="Wirklich Bankrott erklären? Dein Besitz geht an die Gläubiger."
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
    margin: 0.6rem 1rem;
    padding: 0.7rem 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .mine {
    margin: 0 0 0.6rem;
    font-weight: 600;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  ul {
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
  }
  ul:empty {
    display: none;
  }
</style>
