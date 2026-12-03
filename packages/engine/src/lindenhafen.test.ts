import { describe, expect, it } from "vitest";
import { validateBoard } from "./board/validate.js";
import { validateDecks } from "./cards/validate.js";
import { getDecks } from "./boards/index.js";
import { lindenhafen } from "./board-data.js";

const sq = lindenhafen.squares;

describe("lindenhafen", () => {
  it("validates, with valid decks", () => {
    expect(validateBoard(lindenhafen)).toEqual({ ok: true });
    expect(validateDecks(lindenhafen, getDecks("lindenhafen")!)).toEqual({ ok: true });
  });

  it("has the corners and card squares of the layout", () => {
    expect(sq).toHaveLength(36);
    expect(sq[0]).toMatchObject({ kind: "start", name: "Start" });
    expect(sq[9]).toMatchObject({ kind: "jail", name: "Stadtgefängnis" });
    expect(sq[18]).toMatchObject({ kind: "blank", name: "Stadtpark" });
    expect(sq[27]).toMatchObject({ kind: "goToJail", name: "Festgenommen!" });
    for (const i of [4, 22]) {
      expect(sq[i]).toMatchObject({ kind: "card", name: "Stadtanzeiger", deckId: "stadtanzeiger" });
    }
    for (const i of [13, 31]) {
      expect(sq[i]).toMatchObject({ kind: "card", name: "Fundbüro", deckId: "fundbuero" });
    }
  });

  it("lists the groups with their squares and names", () => {
    const expected: [string, string, number, number, string[]][] = [
      ["altstadt", "Altstadt", 1, 3, ["Gerbergasse", "Kantorweg", "Brunnenhof"]],
      [
        "hafenviertel",
        "Hafenviertel",
        5,
        8,
        ["Kranufer", "Speicherzeile", "Lotsenplatz", "Fischmarkt"],
      ],
      ["gartenstadt", "Gartenstadt", 10, 12, ["Fliederweg", "Rosenbogen", "Am Gewächshaus"]],
      [
        "universitaetsviertel",
        "Universitätsviertel",
        14,
        17,
        ["Hörsaalgasse", "Bibliotheksplatz", "Mensaweg", "Laborstraße"],
      ],
      ["messeviertel", "Messeviertel", 19, 21, ["Hallenring", "Ausstellerweg", "Messeturm"]],
      [
        "bergviertel",
        "Bergviertel",
        23,
        26,
        ["Seilbahnweg", "Aussichtsplatz", "Gipfelstraße", "Sternwarte"],
      ],
      ["bankenviertel", "Bankenviertel", 28, 30, ["Börsenplatz", "Tresorgasse", "Kontorhaus"]],
      [
        "villenviertel",
        "Villenviertel",
        32,
        35,
        ["Ahornhöhe", "Zedernhang", "Weinbergterrasse", "Palais am Teich"],
      ],
    ];
    expect(lindenhafen.groups.map((g) => g.id)).toEqual(expected.map((e) => e[0]));
    for (const [id, name, from, to, names] of expected) {
      expect(lindenhafen.groups.find((g) => g.id === id)?.name).toBe(name);
      const inGroup = sq
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => s.kind === "property" && s.groupId === id);
      expect(inGroup.map((x) => x.i)).toEqual(
        Array.from({ length: to - from + 1 }, (_, n) => from + n),
      );
      expect(inGroup.map((x) => x.s.name)).toEqual(names);
    }
  });

  it("follows the price formula", () => {
    const props = sq.filter((s) => s.kind === "property");
    expect(props).toHaveLength(28);
    props.forEach((p, k) => {
      expect(p.price).toBe(60 + 20 * k);
      expect(p.rent).toBe(p.price / 10 + 4);
    });
    expect(props[0]).toMatchObject({ price: 60, rent: 10 });
    expect(props[27]).toMatchObject({ price: 600, rent: 64 });
  });

  it("sets the house cost by board side", () => {
    expect(lindenhafen.groups.map((g) => g.houseCost)).toEqual([
      50, 50, 100, 100, 150, 150, 200, 200,
    ]);
  });

  it("follows the build rent formula", () => {
    const round5 = (x: number) => 5 * Math.floor((x + 2.5) / 5);
    for (const p of sq) {
      if (p.kind !== "property") continue;
      expect(p.buildRents).toEqual([5, 15, 45, 62, 75].map((f) => round5(p.rent * f)));
    }
    const byName = (n: string) => sq.find((s) => s.name === n);
    expect(byName("Gerbergasse")).toMatchObject({ buildRents: [50, 150, 450, 620, 750] });
    expect(byName("Kranufer")).toMatchObject({ buildRents: [80, 240, 720, 990, 1200] });
    expect(byName("Palais am Teich")).toMatchObject({ buildRents: [320, 960, 2880, 3970, 4800] });
  });

  it("has unique lowercase ASCII ids", () => {
    const ids = sq.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(sq[10]!.id).toBe("fliederweg");
    expect(sq[12]!.id).toBe("am-gewaechshaus");
    expect(sq[14]!.id).toBe("hoersaalgasse");
    expect(sq[16]!.id).toBe("mensaweg");
    expect(sq[17]!.id).toBe("laborstrasse");
    expect(sq[9]!.id).toBe("stadtgefaengnis");
    expect(sq[4]!.id).toBe("stadtanzeiger-1");
    expect(sq[31]!.id).toBe("fundbuero-2");
  });

  it("has two valid decks of 16 cards with one Freibrief each", () => {
    const decks = getDecks("lindenhafen")!;
    expect(decks.map((d) => d.id)).toEqual(["stadtanzeiger", "fundbuero"]);
    for (const d of decks) {
      expect(d.cards).toHaveLength(16);
      expect(d.cards.filter((c) => c.effect.type === "jailFree")).toHaveLength(1);
    }
    expect(validateDecks(lindenhafen, decks)).toEqual({ ok: true });
  });

  it("uses every card effect type", () => {
    const types = new Set(
      getDecks("lindenhafen")!.flatMap((d) => d.cards.map((c) => c.effect.type)),
    );
    expect([...types].sort()).toEqual(
      [
        "collectFromEachPlayer",
        "goToJail",
        "jailFree",
        "moveBy",
        "moveTo",
        "pay",
        "payEachPlayer",
        "payPerBuilding",
        "receive",
      ].sort(),
    );
  });
});
