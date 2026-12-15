<script lang="ts">
  // The one overlay of the app: bottom sheet on phones, centred dialog from 640 px. Owns the focus trap: the first
  // focusable element gets the focus, Tab cycles inside, Escape calls `onclose`. The footer stays visible; only the
  // body scrolls. Sizes follow the visual viewport (`--vv-height`, `--kb-inset` from lib/viewport.ts).
  import type { Snippet } from "svelte";

  let {
    label,
    role = "dialog",
    onclose,
    width = "34rem",
    children,
    footer,
  }: {
    label: string;
    role?: "dialog" | "alertdialog";
    onclose: () => void;
    width?: string;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  let box = $state<HTMLDivElement>();

  const FOCUSABLE = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

  $effect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
      if (prev?.isConnected) prev.focus();
    };
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onclose();
      return;
    }
    if (e.key !== "Tab" || !box) return;
    const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    } else if (!box.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="overlay">
  <div class="sheet" {role} aria-modal="true" aria-label={label} style:--sheet-width={width} bind:this={box}>
    <div class="body">{@render children()}</div>
    {#if footer}
      <div class="footer">{@render footer()}</div>
    {/if}
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-sheet, 30);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: rgba(0, 0, 0, 0.78);
    animation: k-fade-in var(--motion-base) var(--ease-out) both;
    padding: 0 env(safe-area-inset-right) 0 env(safe-area-inset-left);
  }
  .sheet {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: var(--sheet-width);
    max-height: calc(var(--vv-height, 100dvh) - max(1rem, env(safe-area-inset-top)));
    margin-bottom: var(--kb-inset, 0px);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px 14px 0 0;
    overflow: hidden;
    animation: k-slide-up var(--motion-sheet) var(--ease-out) both;
  }
  .body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 1rem;
  }
  .footer {
    flex: none;
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    padding: 0.7rem 1rem max(0.7rem, env(safe-area-inset-bottom));
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
  .footer :global(button) {
    min-height: var(--tap);
    min-width: var(--tap);
    touch-action: manipulation;
  }
  @media (min-width: 640px) {
    .overlay {
      align-items: center;
      padding: 1rem;
    }
    .sheet {
      max-height: calc(var(--vv-height, 100dvh) - 2rem);
      margin-bottom: var(--kb-inset, 0px);
      border-radius: 14px;
      animation-name: k-pop;
    }
  }
</style>
