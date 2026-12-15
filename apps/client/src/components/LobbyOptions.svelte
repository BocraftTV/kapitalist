<script lang="ts">
  // Game options in the lobby: the host picks, everybody else reads. The value always comes from the snapshot.
  import { DEFAULT_BOARD_ID, getBoard } from "@kapitalist/engine/board-data";
  import type { RoomView } from "@kapitalist/shared";
  import type { GameConnection } from "../lib/connection.svelte.js";
  import { settingsMessage } from "../lib/host.js";
  import { POT_OPTIONS, potHint, potSettingText } from "../lib/pot-text.js";
  import ChoiceGroup from "./ChoiceGroup.svelte";

  let { view, conn }: { view: RoomView; conn: GameConnection } = $props();
  const hint = $derived(potHint(getBoard(view.game?.boardId ?? DEFAULT_BOARD_ID)));
</script>

{#if view.you.isHost}
  <ChoiceGroup
    label="Topf"
    options={POT_OPTIONS}
    selected={view.settings.pot}
    hint={hint}
    onpick={(pot) => conn.sendHost(settingsMessage({ pot }))}
  />
{:else}
  <p>{potSettingText(view.settings.pot)}</p>
  <p class="muted">{hint}</p>
{/if}

<style>
  .muted {
    color: var(--muted);
  }
</style>
