/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { groupColors } from "./styles.js";

const css = readFileSync(new URL("../styles/colors.css", import.meta.url), "utf8");

describe("groupColors", () => {
  it("only references variables defined in colors.css", () => {
    for (const [board, map] of Object.entries(groupColors)) {
      for (const [group, value] of Object.entries(map)) {
        const m = value.match(/^var\((--[a-z0-9-]+)\)$/);
        expect(m, `${board}/${group}`).not.toBeNull();
        expect(css, `${board}/${group}`).toMatch(new RegExp(`${m![1]}:\\s*#[0-9a-fA-F]{6}\\s*;`));
      }
    }
  });

  it("maps exactly the 8 lindenhafen groups", () => {
    expect(Object.keys(groupColors.lindenhafen!).sort()).toEqual(
      [
        "altstadt",
        "bankenviertel",
        "bergviertel",
        "gartenstadt",
        "hafenviertel",
        "messeviertel",
        "universitaetsviertel",
        "villenviertel",
      ].sort(),
    );
  });
});
