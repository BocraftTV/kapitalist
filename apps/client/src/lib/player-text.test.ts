import { describe, expect, it } from "vitest";
import { testbrett } from "@kapitalist/engine/board-data";
import { jailText, ownedSquares, propertyCountText } from "./player-text.js";

describe("ownedSquares", () => {
  it("lists a player's properties in board order", () => {
    const props = testbrett.squares.flatMap((s, i) => (s.kind === "property" ? [{ s, i }] : []));
    const [p0, p1, p2] = props;
    const owners = { [p2!.s.id]: "a", [p0!.s.id]: "a", [p1!.s.id]: "b" };
    const got = ownedSquares(testbrett, owners, "a");
    expect(got.map((x) => x.index)).toEqual([p0!.i, p2!.i]);
    expect(got[0]!.name).toBe(p0!.s.name);
    expect(ownedSquares(testbrett, owners, "c")).toEqual([]);
  });
});

describe("ownedSquares with ferries and utilities", () => {
  it("includes them with null group", () => {
    const owners: Record<string, string> = {};
    for (const s of testbrett.squares)
      if (s.kind === "ferry" || s.kind === "utility") owners[s.id] = "a";
    const got = ownedSquares(testbrett, owners, "a");
    for (const o of got) {
      expect(o.groupId).toBeNull();
      expect(["ferry", "utility"]).toContain(o.kind);
    }
  });
});

describe("jailText", () => {
  it("covers the states", () => {
    expect(jailText(undefined)).toBeNull();
    expect(jailText(0)).toBe("im Gefängnis");
    expect(jailText(1)).toBe("im Gefängnis (1 Fehlversuch)");
    expect(jailText(2)).toBe("im Gefängnis (2 Fehlversuche)");
  });
});

describe("propertyCountText", () => {
  it("pluralizes", () => {
    expect(propertyCountText(0)).toBe("keine Grundstücke");
    expect(propertyCountText(1)).toBe("1 Grundstück");
    expect(propertyCountText(4)).toBe("4 Grundstücke");
  });
});
