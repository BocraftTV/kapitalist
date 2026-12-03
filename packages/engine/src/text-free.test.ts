import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getCardText } from "./board-data.js";
import { getDecks } from "./boards/index.js";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sourceFiles(join(dir, e.name))
      : e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")
        ? [join(dir, e.name)]
        : [],
  );
}

const root = new URL(".", import.meta.url).pathname;
const boardIds = ["testbrett", "lindenhafen"];

describe("card texts are display data", () => {
  it("is imported by board-data.ts only", () => {
    for (const f of sourceFiles(root)) {
      if (f.endsWith("board-data.ts") || f.endsWith(".card-texts.ts")) continue;
      expect(readFileSync(f, "utf8"), f).not.toMatch(/card-texts/);
    }
    expect(readFileSync(join(root, "board-data.ts"), "utf8")).toMatch(/card-texts\.js/);
  });

  it("keeps text fields out of the card data", () => {
    for (const id of boardIds) {
      for (const d of getDecks(id)!) {
        for (const c of d.cards) {
          expect(Object.keys(c).sort(), c.id).toEqual(["effect", "id"]);
        }
      }
    }
  });

  it("has a text for every card and a card for every text", () => {
    for (const id of boardIds) {
      const ids = getDecks(id)!.flatMap((d) => d.cards.map((c) => c.id));
      for (const cardId of ids) {
        expect(getCardText(id, cardId)?.trim(), `${id}/${cardId}`).toBeTruthy();
      }
      const src = readFileSync(join(root, "boards", `${id}.card-texts.ts`), "utf8");
      const textIds = [...src.matchAll(/^\s*"([a-z-]+)":/gm)].map((m) => m[1]);
      expect(textIds.sort()).toEqual([...ids].sort());
    }
    expect(getCardText("nope", "x")).toBeUndefined();
    expect(getCardText("lindenhafen", "x")).toBeUndefined();
  });

  it("avoids the purity words in texts", () => {
    for (const id of boardIds) {
      for (const d of getDecks(id)!) {
        for (const c of d.cards) {
          expect(getCardText(id, c.id)!, c.id).not.toMatch(/\b(Date|process|console)\b/);
        }
      }
    }
  });
});
