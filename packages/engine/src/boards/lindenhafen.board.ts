import type { BoardDefinition, BuildRents, GroupDef, Square } from "../board/types.js";

// Default board "Lindenhafen" (docs/rules.md section 2.1): 36 squares, four sides of 9.
//
// Price formula: the 28 properties are counted in board order, k = 0..27.
//   price = 60 + 20 * k        (60 to 600 K$)
//   rent  = price / 10 + 4     (10 to 64 K$; always an integer, because price is a multiple of 20)
//
// Building formulas:
//   houseCost  = 50 * (floor(first square of the group / 9) + 1)   (board side 1..4: 50, 100, 150, 200 K$)
//   buildRents = round5(rent * [5, 15, 45, 62, 75])                (levels 1..5, level 5 is the hotel)
//   round5(x)  = 5 * floor((x + 2.5) / 5)                          (nearest 5 K$, half up)

interface GroupSpec {
  group: Omit<GroupDef, "houseCost">;
  names: string[];
}

// Properties by group, in board order.
const propertyGroups: Record<number, GroupSpec> = {
  1: {
    group: { id: "altstadt", name: "Altstadt" },
    names: ["Gerbergasse", "Kantorweg", "Brunnenhof"],
  },
  5: {
    group: { id: "hafenviertel", name: "Hafenviertel" },
    names: ["Kranufer", "Speicherzeile", "Lotsenplatz", "Fischmarkt"],
  },
  10: {
    group: { id: "gartenstadt", name: "Gartenstadt" },
    names: ["Fliederweg", "Rosenbogen", "Am Gewächshaus"],
  },
  14: {
    group: { id: "universitaetsviertel", name: "Universitätsviertel" },
    names: ["Hörsaalgasse", "Bibliotheksplatz", "Mensaweg", "Laborstraße"],
  },
  19: {
    group: { id: "messeviertel", name: "Messeviertel" },
    names: ["Hallenring", "Ausstellerweg", "Messeturm"],
  },
  23: {
    group: { id: "bergviertel", name: "Bergviertel" },
    names: ["Seilbahnweg", "Aussichtsplatz", "Gipfelstraße", "Sternwarte"],
  },
  28: {
    group: { id: "bankenviertel", name: "Bankenviertel" },
    names: ["Börsenplatz", "Tresorgasse", "Kontorhaus"],
  },
  32: {
    group: { id: "villenviertel", name: "Villenviertel" },
    names: ["Ahornhöhe", "Zedernhang", "Weinbergterrasse", "Palais am Teich"],
  },
};

// Non-property squares by index.
const fixed: Record<number, Square> = {
  0: { kind: "start", id: "start", name: "Start" },
  4: { kind: "card", id: "stadtanzeiger-1", name: "Stadtanzeiger", deckId: "stadtanzeiger" },
  9: { kind: "jail", id: "stadtgefaengnis", name: "Stadtgefängnis" },
  13: { kind: "card", id: "fundbuero-1", name: "Fundbüro", deckId: "fundbuero" },
  18: { kind: "blank", id: "stadtpark", name: "Stadtpark" },
  22: { kind: "card", id: "stadtanzeiger-2", name: "Stadtanzeiger", deckId: "stadtanzeiger" },
  27: { kind: "goToJail", id: "festgenommen", name: "Festgenommen!" },
  31: { kind: "card", id: "fundbuero-2", name: "Fundbüro", deckId: "fundbuero" },
};

const SIZE = 36;
const SIDE = 9;
const RENT_FACTORS = [5, 15, 45, 62, 75] as const;

function round5(x: number): number {
  return 5 * Math.floor((x + 2.5) / 5);
}

/** Lowercase ASCII slug: umlauts and sharp s transliterated, spaces become dashes. */
function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/ /g, "-");
}

function buildSquares(): Square[] {
  const squares: Square[] = [];
  let k = 0;
  let current: { spec: GroupSpec; start: number } | undefined;
  for (let i = 0; i < SIZE; i++) {
    const f = fixed[i];
    if (f) {
      squares.push(f);
      continue;
    }
    const spec = propertyGroups[i];
    if (spec) current = { spec, start: i };
    if (!current) throw new Error(`lindenhafen: no square definition for index ${i}`);
    const name = current.spec.names[i - current.start];
    if (name === undefined) throw new Error(`lindenhafen: no property name for index ${i}`);
    const price = 60 + 20 * k;
    const rent = price / 10 + 4;
    squares.push({
      kind: "property",
      id: slug(name),
      name,
      groupId: current.spec.group.id,
      price,
      rent,
      buildRents: RENT_FACTORS.map((f) => round5(rent * f)) as unknown as BuildRents,
    });
    k++;
  }
  return squares;
}

export const lindenhafen: BoardDefinition = {
  id: "lindenhafen",
  name: "Lindenhafen",
  squares: buildSquares(),
  groups: Object.entries(propertyGroups).map(([first, s]) => ({
    ...s.group,
    houseCost: 50 * (Math.floor(Number(first) / SIDE) + 1),
  })),
  deckIds: ["stadtanzeiger", "fundbuero"],
};
