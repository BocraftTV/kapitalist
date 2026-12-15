import { describe, expect, it } from "vitest";
import { acceptStoredState } from "./state-check.js";
import { STATE_VERSION } from "./state-version.js";

describe("acceptStoredState", () => {
  it("accepts the current version", () => {
    const raw = { stateVersion: STATE_VERSION, turn: 1 };
    const r = acceptStoredState(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toBe(raw);
  });

  it.each([
    ["version 0", { stateVersion: 0 }, 0],
    ["version 1", { stateVersion: 1 }, 1],
    ["version 2", { stateVersion: 2 }, 2],
    ["version 3", { stateVersion: 3 }, 3],
    ["version 4", { stateVersion: 4 }, 4],
    ["version 5", { stateVersion: 5 }, 5],
    ["version 6", { stateVersion: 6 }, 6],
    ["string version", { stateVersion: "3" }, null],
    ["missing version", { turn: 1 }, null],
    ["null", null, null],
    ["array", [], null],
    ["string", "x", null],
  ])("rejects %s", (_n, raw, found) => {
    expect(acceptStoredState(raw)).toEqual({ ok: false, code: "STATE_UNSUPPORTED", found });
  });
});
