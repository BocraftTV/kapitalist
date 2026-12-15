<script lang="ts">
  // Player tokens above the ring. Tokens sit at their true position (CSS); animations only overlay a transform.
  import type { RoomView } from "@kapitalist/shared";
  import type { AnimationPlan, MoveSegment } from "../lib/anim-plan.js";
  import { motionMs, prefersReducedMotion, walkStepMs } from "../lib/motion.js";
  import { isolatePlayerName } from "../lib/player-name.js";
  import { tokenSlot, type RingCell } from "../lib/ring.js";

  type Game = NonNullable<RoomView["game"]>;

  interface LayerPlayer {
    id: string;
    name: string;
  }

  let {
    layout,
    side,
    game,
    players,
    colorOf,
    plan,
  }: {
    layout: RingCell[];
    side: number;
    game: Game;
    players: LayerPlayer[];
    colorOf: (id: string) => string;
    /** Animation plan for this snapshot, computed once by BoardView. */
    plan: AnimationPlan;
  } = $props();

  const ring = 2; // px: ring padding and gap, see BoardView
  const inJail = (id: string) => Object.hasOwn(game.jail, id);

  const placed = $derived(
    players.map((p) => {
      const index = game.positions[p.id] ?? 0;
      const mates = players.filter((q) => (game.positions[q.id] ?? 0) === index);
      const slot = tokenSlot(mates.indexOf(p), mates.length);
      const cell = layout[index] ?? layout[0]!;
      // Tokens sit in the lower part of the square (between name and price), so names stay readable.
      return { p, col: cell.col - 1, row: cell.row - 1, sx: slot.x / 100, sy: 0.4 + (0.3 * slot.y) / 100 };
    }),
  );

  let root = $state<HTMLElement>();
  let running: Animation[] = [];
  // Plain variable on purpose: it must not trigger the effect.

  /** Centre of a square in px inside the layer of width `width`. */
  function centre(index: number, width: number): { x: number; y: number } {
    const pitch = (width - ring) / side;
    const cell = layout[index] ?? layout[0]!;
    const half = (pitch - ring) / 2;
    return { x: ring + (cell.col - 1) * pitch + half, y: ring + (cell.row - 1) * pitch + half };
  }

  interface Frame {
    ms: number;
    x: number;
    y: number;
    opacity: number;
  }

  function framesFor(from: number, segments: MoveSegment[], width: number): Frame[] {
    const step = motionMs("step", 110);
    const max = motionMs("walk-max", 1000);
    const fade = motionMs("fast", 150) / 2;
    const steps = segments.reduce((n, s) => n + (s.kind === "walk" ? s.path.length : 0), 0);
    const per = walkStepMs(steps, step, max);
    const at = (i: number, opacity: number, ms: number): Frame => ({ ms, ...centre(i, width), opacity });
    const frames: Frame[] = [at(from, 1, 0)];
    for (const seg of segments) {
      if (seg.kind === "walk") {
        for (const i of seg.path) frames.push(at(i, 1, per));
      } else {
        const last = frames[frames.length - 1]!;
        frames.push({ ...last, opacity: 0, ms: fade });
        frames.push({ ...at(seg.to, 0, 0) });
        frames.push(at(seg.to, 1, fade));
      }
    }
    return frames;
  }

  $effect(() => {
    const next = game;
    const current = plan;
    for (const a of running) a.cancel();
    running = [];
    if (!root || prefersReducedMotion()) return;
    const width = root.offsetWidth;
    if (width <= 0) return;
    for (const move of current.moves) {
      const el = root.querySelector<HTMLElement>(`[data-player="${CSS.escape(move.playerId)}"]`);
      if (!el || typeof el.animate !== "function") continue;
      const frames = framesFor(move.from, move.segments, width);
      const total = frames.reduce((s, f) => s + f.ms, 0);
      if (total <= 0) continue;
      const home = centre(next.positions[move.playerId] ?? 0, width);
      const slotEl = placed.find((t) => t.p.id === move.playerId);
      const slotShift = slotEl
        ? { x: (slotEl.sx - 0.5) * ((width - ring) / side - ring), y: (slotEl.sy - 0.5) * ((width - ring) / side - ring) }
        : { x: 0, y: 0 };
      let t = 0;
      const keyframes = frames.map((f, k) => {
        t += f.ms;
        const last = k === frames.length - 1;
        // Intermediate squares use the square centre; the end uses the real slot (offset 0 = true position).
        const dx = last ? 0 : f.x - home.x - slotShift.x;
        const dy = last ? 0 : f.y - home.y - slotShift.y;
        return { transform: `translate(${dx}px, ${dy}px)`, opacity: f.opacity, offset: t / total };
      });
      running.push(el.animate(keyframes, { duration: total, easing: "linear" }));
    }
    return () => {
      for (const a of running) a.cancel();
      running = [];
    };
  });
</script>

<div class="layer" bind:this={root} style:--side={side}>
  {#each placed as t (t.p.id)}
    <span
      class="token"
      class:active={t.p.id === game.activePlayerId}
      class:jailed={inJail(t.p.id)}
      data-player={t.p.id}
      style:--col={t.col}
      style:--row={t.row}
      style:--sx={t.sx}
      style:--sy={t.sy}
      style:background={colorOf(t.p.id)}
      role="img"
      aria-label={inJail(t.p.id)
        ? `${isolatePlayerName(t.p.name)} (im Gefängnis)`
        : isolatePlayerName(t.p.name)}
    ></span>
  {/each}
</div>

<style>
  .layer { position: absolute; inset: 0; pointer-events: none; --pitch: calc((100% - 2px) / var(--side)); }
  .token {
    position: absolute;
    left: calc(2px + var(--col) * var(--pitch) + (var(--pitch) - 2px) * var(--sx));
    top: calc(2px + var(--row) * var(--pitch) + (var(--pitch) - 2px) * var(--sy));
    translate: -50% -50%;
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    border: 2px solid var(--token-outline);
    box-sizing: border-box;
    will-change: transform;
  }
  .token.jailed { border-style: dashed; }
  .token.active { outline: 2px solid var(--token-outline); outline-offset: 1px; }
  @container ring (max-width: 599px) {
    .token { width: 0.6rem; height: 0.6rem; border-width: 1px; }
  }
</style>
