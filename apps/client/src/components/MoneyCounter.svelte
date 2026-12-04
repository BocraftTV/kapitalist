<script lang="ts">
  // Shows an amount; counts to a new value and flashes a delta badge. No animation on first render.
  import { onDestroy, untrack } from "svelte";
  import { formatMoney } from "../lib/money.js";
  import { motionMs, prefersReducedMotion } from "../lib/motion.js";
  import { deltaText, easeOutCubic, tweenInt } from "../lib/tween.js";

  let { value, label }: { value: number; label?: string } = $props();

  let display = $state(untrack(() => value));
  let badge = $state<{ id: number; text: string; up: boolean } | null>(null);
  let badgeId = 0;
  let last = untrack(() => value);
  let frame = 0;
  let badgeTimer: ReturnType<typeof setTimeout> | undefined;

  function stop(): void {
    if (frame !== 0) cancelAnimationFrame(frame);
    frame = 0;
  }

  $effect(() => {
    const next = value;
    if (next === last) return;
    const delta = next - last;
    last = next;
    stop();
    badgeId += 1;
    badge = { id: badgeId, text: deltaText(delta), up: delta > 0 };
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => (badge = null), motionMs("badge", 1200));
    const duration = motionMs("money", 600);
    if (prefersReducedMotion() || duration <= 0 || typeof requestAnimationFrame !== "function") {
      display = next;
      return;
    }
    const from = untrack(() => display);
    let start: number | undefined;
    const step = (now: number): void => {
      start ??= now;
      const t = (now - start) / duration;
      if (t >= 1) {
        display = next;
        frame = 0;
        return;
      }
      display = tweenInt(from, next, easeOutCubic(t));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  });

  onDestroy(() => {
    stop();
    clearTimeout(badgeTimer);
  });
</script>

<span class="counter">
  <span aria-hidden="true">{formatMoney(display)}</span>
  <span class="sr">{label ? `${label}: ` : ""}{formatMoney(value)}</span>
  {#if badge}
    {#key badge.id}
      <span class="badge" class:up={badge.up} class:down={!badge.up} aria-hidden="true">{badge.text}</span>
    {/key}
  {/if}
</span>

<style>
  .counter {
    position: relative;
    display: inline-block;
    font-variant-numeric: tabular-nums;
  }
  .badge {
    position: absolute;
    right: 0;
    top: 100%;
    z-index: 1;
    padding: 0 0.3rem;
    border-radius: 0.5rem;
    background: var(--panel);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    animation: k-badge var(--motion-badge) var(--ease-out) forwards;
  }
  .up {
    color: var(--ok);
  }
  .down {
    color: var(--danger);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
