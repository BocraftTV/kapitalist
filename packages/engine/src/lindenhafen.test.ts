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

  it("has the corners, card squares, ferries, utilities and taxes of the layout", () => {
    expect(sq).toHaveLength(40);
    const count = (k: string) => sq.filter((s) => s.kind === k).length;
    expect(count("property")).toBe(22);
    expect(count("ferry")).toBe(4);
    expect(count("utility")).toBe(2);
    expect(count("tax")).toBe(2);
    expect(count("card")).toBe(6);
    expect(count("start") + count("jail") + count("blank") + count("goToJail")).toBe(4);
    expect(sq[0]).toMatchObject({ kind: "start", name: "Start" });
    expect(sq[10]).toMatchObject({ kind: "jail", name: "Stadtgefängnis" });
    expect(sq[20]).toMatchObject({ kind: "blank", name: "Stadtpark" });
    expect(sq[30]).toMatchObject({ kind: "goToJail", name: "Festgenommen!" });
    for (const i of [7, 22, 36]) {
      expect(sq[i]).toMatchObject({ kind: "card", name: "Stadtanzeiger", deckId: "stadtanzeiger" });
    }
    for (const i of [2, 17, 33]) {
      expect(sq[i]).toMatchObject({ kind: "card", name: "Fundbüro", deckId: "fundbuero" });
    }
    for (const i of [5, 15, 25, 35]) expect(sq[i]).toMatchObject({ kind: "ferry", price: 200 });
    expect(
      sq.map((s, i) => (s.kind === "ferry" ? s.name : i)).filter((v) => typeof v === "string"),
    ).toEqual(["Anleger Süd", "Anleger West", "Anleger Nord", "Anleger Ost"]);
    expect(sq[12]).toMatchObject({ kind: "utility", id: "kraftwerk-am-kai", price: 150 });
    expect(sq[28]).toMatchObject({ kind: "utility", id: "wasserturm", price: 150 });
    expect(sq[4]).toMatchObject({ kind: "tax", id: "hafengebuehr", amount: 200 });
    expect(sq[38]).toMatchObject({ kind: "tax", id: "kurtaxe", amount: 100 });
  });

  it("lists the groups with their squares and names", () => {
    const expected: [string, string, number[], string[]][] = [
      ["altstadt", "Altstadt", [1, 3], ["Gerbergasse", "Brunnenhof"]],
      ["hafenviertel", "Hafenviertel", [6, 8, 9], ["Kranufer", "Lotsenplatz", "Fischmarkt"]],
      ["gartenstadt", "Gartenstadt", [11, 13, 14], ["Fliederweg", "Rosenbogen", "Am Gewächshaus"]],
      [
        "universitaetsviertel",
        "Universitätsviertel",
        [16, 18, 19],
        ["Hörsaalgasse", "Bibliotheksplatz", "Laborstraße"],
      ],
      ["messeviertel", "Messeviertel", [21, 23, 24], ["Hallenring", "Ausstellerweg", "Messeturm"]],
      ["bergviertel", "Bergviertel", [26, 27, 29], ["Seilbahnweg", "Aussichtsplatz", "Sternwarte"]],
      [
        "bankenviertel",
        "Bankenviertel",
        [31, 32, 34],
        ["Börsenplatz", "Tresorgasse", "Kontorhaus"],
      ],
      ["villenviertel", "Villenviertel", [37, 39], ["Zedernhang", "Palais am Teich"]],
    ];
    expect(lindenhafen.groups.map((g) => g.id)).toEqual(expected.map((e) => e[0]));
    for (const [id, name, indices, names] of expected) {
      expect(lindenhafen.groups.find((g) => g.id === id)?.name).toBe(name);
      const inGroup = sq
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => s.kind === "property" && s.groupId === id);
      expect(inGroup.map((x) => x.i)).toEqual(indices);
      expect(inGroup.map((x) => x.s.name)).toEqual(names);
    }
    const old = ["Kantorweg", "Speicherzeile", "Mensaweg", "Gipfelstraße", "Ahornhöhe"];
    for (const n of [...old, "Weinbergterrasse"]) expect(sq.some((s) => s.name === n)).toBe(false);
  });

  it("follows the price formula", () => {
    const props = sq.filter((s) => s.kind === "property");
    expect(props).toHaveLength(22);
    const prices = [
      60, 80, 90, 110, 120, 140, 160, 170, 190, 210, 220, 240, 250, 270, 290, 300, 320, 340, 350,
      370, 380, 400,
    ];
    props.forEach((p, k) => {
      expect(p.price).toBe(prices[k]);
      expect(p.rent).toBe(p.price / 10 + 4);
      if (k > 0) expect(p.price).toBeGreaterThan(props[k - 1]!.price);
    });
    expect(props[0]).toMatchObject({ price: 60, rent: 10 });
    expect(props[21]).toMatchObject({ price: 400, rent: 44 });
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
    expect(byName("Kranufer")).toMatchObject({ buildRents: [65, 195, 585, 805, 975] });
    expect(byName("Palais am Teich")).toMatchObject({ buildRents: [220, 660, 1980, 2730, 3300] });
  });

  it("has unique lowercase ASCII ids", () => {
    const ids = sq.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(sq[11]!.id).toBe("fliederweg");
    expect(sq[14]!.id).toBe("am-gewaechshaus");
    expect(sq[16]!.id).toBe("hoersaalgasse");
    expect(sq[19]!.id).toBe("laborstrasse");
    expect(sq[10]!.id).toBe("stadtgefaengnis");
    expect(sq[7]!.id).toBe("stadtanzeiger-1");
    expect(sq[33]!.id).toBe("fundbuero-3");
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
        "moveToNearest",
        "pay",
        "payEachPlayer",
        "payPerBuilding",
        "receive",
      ].sort(),
    );
  });
});
