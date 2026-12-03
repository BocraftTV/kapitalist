import type { BoardDefinition, BuildRents, GroupDef, Square } from "../board/types.js";

// Default board "Lindenhafen" (docs/rules.md section 2.1): 40 squares, four sides of 10.
//
// Price formula: the 22 streets are counted in board order, k = 0..21.
//   price = 60 + 10 * round(34 * k / 21)   (60 to 400 K$, strictly increasing)
//   rent  = price / 10 + 4                 (10 to 44 K$; always an integer, because price is a multiple of 10)
// Ferries cost 200 K$, utilities 150 K$; the taxes (200 and 100 K$) are board data.
//
// Building formulas:
//   houseCost  = 50 * (floor(first square of the group / 10) + 1)  (board side 1..4: 50, 100, 150, 200 K$)
//   buildRents = round5(rent * [5, 15, 45, 62, 75])                (levels 1..5, level 5 is the hotel)
//   round5(x)  = 5 * floor((x + 2.5) / 5)                          (nearest 5 K$, half up)

type Layout = Square | { street: string; group: string };

const GROUPS: Omit<GroupDef, "houseCost">[] = [
  { id: "altstadt", name: "Altstadt" },
  { id: "hafenviertel", name: "Hafenviertel" },
  { id: "gartenstadt", name: "Gartenstadt" },
  { id: "universitaetsviertel", name: "Universitätsviertel" },
  { id: "messeviertel", name: "Messeviertel" },
  { id: "bergviertel", name: "Bergviertel" },
  { id: "bankenviertel", name: "Bankenviertel" },
  { id: "villenviertel", name: "Villenviertel" },
];

const street = (name: string, group: string): Layout => ({ street: name, group });
const ferry = (id: string, name: string): Layout => ({ kind: "ferry", id, name, price: 200 });
const utility = (id: string, name: string): Layout => ({ kind: "utility", id, name, price: 150 });
const tax = (id: string, name: string, amount: number): Layout => ({
  kind: "tax",
  id,
  name,
  amount,
});
const sa = (n: number): Layout => ({
  kind: "card",
  id: `stadtanzeiger-${n}`,
  name: "Stadtanzeiger",
  deckId: "stadtanzeiger",
});
const fb = (n: number): Layout => ({
  kind: "card",
  id: `fundbuero-${n}`,
  name: "Fundbüro",
  deckId: "fundbuero",
});

// All 40 squares in board order.
const LAYOUT: Layout[] = [
  { kind: "start", id: "start", name: "Start" },
  street("Gerbergasse", "altstadt"),
  fb(1),
  street("Brunnenhof", "altstadt"),
  tax("hafengebuehr", "Hafengebühr", 200),
  ferry("anleger-sued", "Anleger Süd"),
  street("Kranufer", "hafenviertel"),
  sa(1),
  street("Lotsenplatz", "hafenviertel"),
  street("Fischmarkt", "hafenviertel"),
  { kind: "jail", id: "stadtgefaengnis", name: "Stadtgefängnis" },
  street("Fliederweg", "gartenstadt"),
  utility("kraftwerk-am-kai", "Kraftwerk am Kai"),
  street("Rosenbogen", "gartenstadt"),
  street("Am Gewächshaus", "gartenstadt"),
  ferry("anleger-west", "Anleger West"),
  street("Hörsaalgasse", "universitaetsviertel"),
  fb(2),
  street("Bibliotheksplatz", "universitaetsviertel"),
  street("Laborstraße", "universitaetsviertel"),
  { kind: "blank", id: "stadtpark", name: "Stadtpark" },
  street("Hallenring", "messeviertel"),
  sa(2),
  street("Ausstellerweg", "messeviertel"),
  street("Messeturm", "messeviertel"),
  ferry("anleger-nord", "Anleger Nord"),
  street("Seilbahnweg", "bergviertel"),
  street("Aussichtsplatz", "bergviertel"),
  utility("wasserturm", "Wasserturm"),
  street("Sternwarte", "bergviertel"),
  { kind: "goToJail", id: "festgenommen", name: "Festgenommen!" },
  street("Börsenplatz", "bankenviertel"),
  street("Tresorgasse", "bankenviertel"),
  fb(3),
  street("Kontorhaus", "bankenviertel"),
  ferry("anleger-ost", "Anleger Ost"),
  sa(3),
  street("Zedernhang", "villenviertel"),
  tax("kurtaxe", "Kurtaxe", 100),
  street("Palais am Teich", "villenviertel"),
];

const SIDE = 10;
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
  let k = 0;
  return LAYOUT.map((entry) => {
    if (!("street" in entry)) return entry;
    const price = 60 + 10 * Math.round((34 * k++) / 21);
    const rent = price / 10 + 4;
    return {
      kind: "property",
      id: slug(entry.street),
      name: entry.street,
      groupId: entry.group,
      price,
      rent,
      buildRents: RENT_FACTORS.map((f) => round5(rent * f)) as unknown as BuildRents,
    };
  });
}

const squares = buildSquares();

export const lindenhafen: BoardDefinition = {
  id: "lindenhafen",
  name: "Lindenhafen",
  squares,
  groups: GROUPS.map((g) => {
    const first = squares.findIndex((sq) => sq.kind === "property" && sq.groupId === g.id);
    return { ...g, houseCost: 50 * (Math.floor(first / SIDE) + 1) };
  }),
  deckIds: ["stadtanzeiger", "fundbuero"],
};
