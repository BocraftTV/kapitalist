import { describe, expect, it, vi } from "vitest";
import type { WebSocket } from "ws";
import { kapitalistGame } from "./game.js";
import { Hub } from "./hub.js";
import type { Conn } from "./hub.js";
import type { Store } from "./store.js";

describe("Hub.broadcast", () => {
  it("loads room data once and keeps sending when one snapshot fails", () => {
    const warn = vi.fn();
    const room = {
      id: "R",
      status: "lobby",
      settingsJson: "{}",
      gameNo: 1,
      stateJson: null,
      version: 0,
      createdAt: 0,
      updatedAt: 0,
      lastActivityAt: 0,
    } as const;
    const players = ["p1", "p2"].map((id, seat) => ({
      id,
      roomId: "R",
      name: id,
      tokenHash: "",
      seat,
      isHost: seat === 0,
      removed: false,
    }));
    const store = {
      getRoom: vi.fn(() => room),
      getPlayers: vi.fn(() => players),
    } as unknown as Store;
    const hub = new Hub(store, kapitalistGame, () => 0, { warn });
    const conn = (playerId: string, throwOnSend = false): Conn => ({
      socket: {
        readyState: 1,
        OPEN: 1,
        send: vi.fn(() => {
          if (throwOnSend) throw new Error("socket send failed");
        }),
      } as unknown as WebSocket,
      roomId: "R",
      playerId,
      missedPongs: 0,
    });
    const first = conn("p1", true);
    const second = conn("p2");
    hub.register(first);
    hub.register(second);

    expect(() => hub.broadcast("R")).not.toThrow();
    expect(store.getRoom).toHaveBeenCalledOnce();
    expect(store.getPlayers).toHaveBeenCalledOnce();
    expect(second.socket.send as ReturnType<typeof vi.fn>).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledExactlyOnceWith({ name: "Error" }, "snapshot failed");
  });
});
