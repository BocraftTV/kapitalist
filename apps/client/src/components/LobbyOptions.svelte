<script lang="ts">
  // Game options in the lobby: the host picks, everybody else reads. The value always comes from the snapshot.
  import type { RoomView } from "@kapitalist/shared";
  import type { GameConnection } from "../lib/connection.svelte.js";
  import { settingsMessage } from "../lib/host.js";
  import { POT_OPTIONS, potHint, potSettingText } from "../lib/pot-text.js";
  import ChoiceGroup from "./ChoiceGroup.svelte";

  let { view, conn }: { view: RoomView; conn: GameConnection } = $props();
</script>

{#if view.you.isHost}
  <ChoiceGroup
    label="Topf"
    options={POT_OPTIONS}
    selected={view.settings.pot}
    hint={potHint}
    onpick={(pot) => conn.sendHost(settingsMessage({ pot }))}
  />
{:else}
  <p>{potSettingText(view.settings.pot)}</p>
  <p class="muted">{potHint}</p>
{/if}

<style>
  .muted {
    color: var(--muted);
  }
</style>
