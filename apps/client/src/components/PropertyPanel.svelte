<script lang="ts">
  // The viewer's own squares by group with building, mortgage and rent. Buttons are enabled only through `allowed`.
  import type { BoardDefinition } from "@kapitalist/engine/board-data";
  import type { ActionMessage, RoomView } from "@kapitalist/shared";
  import { groupColor } from "../boards/styles.js";
  import {
    INTEREST_DUE_TEXT,
    MORTGAGED_TEXT,
    buildLabel,
    levelText,
    mortgageLabel,
    redeemLabel,
    sellLabel,
  } from "../lib/estate-text.js";
  import { formatMoney } from "../lib/money.js";
  import { utilityFactorText } from "../lib/square-text.js";

  type Game = NonNullable<RoomView["game"]>;
  let {
    board,
    game,
    me,
    onaction,
  }: { board: BoardDefinition; game: Game; me: string; onaction: (action: ActionMessage) => void } = $props();

  const groups = $derived(
    board.groups
      .map((g) => ({
        group: g,
        squares: board.squares.flatMap((sq) =>
          sq.kind === "property" && sq.groupId === g.id && game.owners[sq.id] === me ? [sq] : [],
        ),
      }))
      .filter((x) => x.squares.length > 0),
  );
  const ferries = $derived(
    board.squares.flatMap((sq) => (sq.kind === "ferry" && game.owners[sq.id] === me ? [sq] : [])),
  );
  const utilities = $derived(
    board.squares.flatMap((sq) => (sq.kind === "utility" && game.owners[sq.id] === me ? [sq] : [])),
  );
  const a = $derived(game.allowed);
</script>

{#snippet mortgageButtons(id: string)}
  {@const terms = game.terms[id]}
  {#if a.mortgage.includes(id) && terms}
    <button class="secondary" onclick={() => onaction({ type: "mortgage", squareId: id })}>
      {mortgageLabel(terms.mortgage)}
    </button>
  {/if}
  {#if a.redeem.includes(id) && terms}
    <button class="secondary" onclick={() => onaction({ type: "redeem", squareId: id })}>
      {redeemLabel(terms.redeem)}
    </button>
  {/if}
{/snippet}

{#snippet extraSection(title: string, squares: { id: string; name: string; kind: string }[])}
  {#if squares.length > 0}
    <div class="group">
      <h3>{title}</h3>
      <ul>
        {#each squares as sq (sq.id)}
          <li>
            <div class="info">
              <strong>{sq.name}</strong>
              {#if game.mortgaged.includes(sq.id)}<span class="tag">{MORTGAGED_TEXT}</span>{/if}
              {#if game.interestDue.includes(sq.id)}<span class="tag">{INTEREST_DUE_TEXT}</span>{/if}
              <span class="rent">
                {sq.kind === "ferry"
                  ? `Miete ${formatMoney(game.rents[sq.id] ?? 0)}`
                  : utilityFactorText(game.utilityFactors[sq.id] ?? 0)}
              </span>
            </div>
            <div class="buttons">{@render mortgageButtons(sq.id)}</div>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
{/snippet}

{#if groups.length > 0 || ferries.length > 0 || utilities.length > 0}
  <details class="estate">
    <summary>Meine Grundstücke</summary>
    {#each groups as { group, squares } (group.id)}
      <div class="group">
        <h3 style:border-color={groupColor(game.boardId, group.id)}>{group.name}</h3>
        <ul>
          {#each squares as sq (sq.id)}
            {@const terms = game.terms[sq.id]}
            <li>
              <div class="info">
                <strong>{sq.name}</strong>
                <span class="tag">{levelText(game.buildings[sq.id] ?? 0)}</span>
                {#if game.mortgaged.includes(sq.id)}<span class="tag">{MORTGAGED_TEXT}</span>{/if}
                {#if game.interestDue.includes(sq.id)}<span class="tag">{INTEREST_DUE_TEXT}</span>{/if}
                <span class="rent">Miete {formatMoney(game.rents[sq.id] ?? 0)}</span>
              </div>
              <div class="buttons">
                {#if a.build.includes(sq.id)}
                  <button onclick={() => onaction({ type: "build", squareId: sq.id })}>
                    {buildLabel(group.houseCost)}
                  </button>
                {/if}
                {#if a.sellBuilding.includes(sq.id) && terms}
                  <button class="secondary" onclick={() => onaction({ type: "sellBuilding", squareId: sq.id })}>
                    {sellLabel(terms.sell)}
                  </button>
                {/if}
                {@render mortgageButtons(sq.id)}
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
    {@render extraSection("Anleger", ferries)}
    {@render extraSection("Werke", utilities)}
  </details>
{/if}

<style>
  .estate {
    margin: 0.6rem 1rem;
    padding: 0.5rem 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    font-weight: 600;
  }
  h3 {
    margin: 0.5rem 0 0.3rem;
    padding-left: 0.5rem;
    border-left: 6px solid var(--line);
    font-size: 1rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.3rem 0;
  }
  .info {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .rent {
    opacity: 0.8;
  }
  .buttons button {
    min-height: var(--tap);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
</style>
