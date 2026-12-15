import { describe, expect, it } from "vitest";
import { clientMessageSchema } from "@kapitalist/shared";
import type { RoomView } from "@kapitalist/shared";
import { isolatePlayerName } from "./player-name.js";
import {
  backToLobbyMessage,
  canBackToLobby,
  confirmRemoveText,
  confirmSkipText,
  confirmTransferText,
  genitive,
  hostControls,
  nameWithMark,
  playerStatus,
  removeMessage,
  skipMessage,
  transferMessage,
} from "./host.js";

type Row = RoomView["players"][number];
const row = (id: string, o: Partial<Row> = {}): Row => ({
  id,
  name: id.toUpperCase(),
  seat: 0,
  isHost: false,
  connected: true,
  removed: false,
  ...o,
});

function view(o: {
  me: string;
  status?: RoomView["status"];
  players?: Row[];
  active?: string;
  winners?: string[];
  removed?: string[];
  bankrupt?: string[];
  turn?: number;
}): RoomView {
  const players = o.players ?? [row("a", { isHost: true }), row("b"), row("c")];
  const status = o.status ?? "playing";
  const game: RoomView["game"] =
    status === "lobby"
      ? null
      : {
          boardId: "testbrett",
          pot: null,
          playerOrder: players.map((p) => p.id),
          activePlayerId: o.active ?? "b",
          turnPhase: "roll",
          turn: o.turn ?? 7,
          positions: {},
          lastRoll: null,
          winnerIds: o.winners ?? [],
          removedPlayerIds: o.removed ?? [],
          bankruptPlayerIds: o.bankrupt ?? [],
          money: {},
          owners: {},
          jail: {},
          doublesInTurn: 0,
          offerSquare: null,
          jailFee: 50,
          deckCounts: {},
          buildings: {},
          mortgaged: [],
          interestDue: [],
          supply: { houses: 32, hotels: 12 },
          debts: [],
          rents: {},
          ferryRents: [],
          utilityMultipliers: [],
          utilityFactors: {},
          terms: {},
          auction: null,
          auctionQueue: [],
          trade: null,
          tradeable: [],
          jailCards: {},
          log: [],
          allowed: {
            rollDice: false,
            endTurn: false,
            buyProperty: false,
            declineProperty: false,
            payJailFee: false,
            build: [],
            sellBuilding: [],
            mortgage: [],
            redeem: [],
            payDebt: false,
            declareBankruptcy: false,
            bid: false,
            passAuction: false,
            useJailCard: false,
            proposeTrade: [],
            acceptTrade: false,
            declineTrade: false,
            withdrawTrade: false,
          },
        };
  return {
    roomId: "ABCD",
    status,
    version: 1,
    you: { playerId: o.me, isHost: players.find((p) => p.id === o.me)?.isHost ?? false },
    players,
    settings: { pot: false },
    gameNo: 1,
    publicUrl: null,
    endReason: null,
    game,
  };
}

describe("hostControls", () => {
  it("guests get nothing", () => {
    const c = hostControls(view({ me: "b" }));
    expect(c["a"]).toEqual({ skip: false, remove: false, transfer: false });
  });

  it("host: skip only the active player, remove and transfer others", () => {
    const c = hostControls(view({ me: "a" }));
    expect(c["b"]).toEqual({ skip: true, remove: true, transfer: true });
    expect(c["c"]).toEqual({ skip: false, remove: true, transfer: true });
  });

  it("the host may skip his own turn, but not remove or hand over to himself", () => {
    const c = hostControls(view({ me: "a", active: "a" }));
    expect(c["a"]).toEqual({ skip: true, remove: false, transfer: false });
  });

  it("lobby: remove and transfer, no skip", () => {
    const c = hostControls(view({ me: "a", status: "lobby" }));
    expect(c["b"]).toEqual({ skip: false, remove: true, transfer: true });
  });

  it("after the end: no skip, no remove; the handover stays possible", () => {
    const c = hostControls(view({ me: "a", status: "finished", winners: ["b"], active: "b" }));
    expect(c["b"]).toEqual({ skip: false, remove: false, transfer: true });
  });

  it("removed players get nothing; a handover is offered only to a connected player", () => {
    const players = [
      row("a", { isHost: true }),
      row("b", { removed: true }),
      row("c", { connected: false }),
    ];
    const c = hostControls(view({ me: "a", players, removed: ["b"], active: "c" }));
    expect(c["b"]).toEqual({ skip: false, remove: false, transfer: false });
    expect(c["c"]).toEqual({ skip: true, remove: true, transfer: false });
  });

  it("bankrupt players get no skip and no remove; the handover stays possible", () => {
    const c = hostControls(view({ me: "a", bankrupt: ["b"], active: "b" }));
    expect(c["b"]).toEqual({ skip: false, remove: false, transfer: true });
  });

  it("back to the lobby: only the host, only when finished", () => {
    expect(canBackToLobby(view({ me: "a", status: "finished", winners: ["b"] }))).toBe(true);
    expect(canBackToLobby(view({ me: "b", status: "finished", winners: ["b"] }))).toBe(false);
    expect(canBackToLobby(view({ me: "a" }))).toBe(false);
  });
});

describe("messages", () => {
  it("the skip message takes the turn from the view", () => {
    const v = view({ me: "a", turn: 12 });
    expect(skipMessage(v.game!)).toEqual({ type: "host", action: { type: "skipTurn", turn: 12 } });
  });

  it("every message is valid on the wire", () => {
    for (const m of [
      skipMessage({ turn: 3 }),
      removeMessage("9a2e"),
      transferMessage("9a2e"),
      backToLobbyMessage(),
    ]) {
      expect(clientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(true);
    }
  });
});

describe("playerStatus", () => {
  it("is removed or active", () => {
    const g = view({ me: "a", removed: ["c"] }).game!;
    expect(playerStatus(g, "a")).toBe("active");
    expect(playerStatus(g, "c")).toBe("removed");
    const b = view({ me: "a", bankrupt: ["b"] }).game!;
    expect(playerStatus(b, "b")).toBe("bankrupt");
    expect(playerStatus(b, "a")).toBe("active");
  });
});

describe("dialog texts", () => {
  it("name the player", () => {
    expect(confirmSkipText("Anna")).toBe(`${isolatePlayerName("Annas")} Zug beenden?`);
    expect(confirmSkipText("Max")).toBe(`${isolatePlayerName("Max'")} Zug beenden?`);
    expect(confirmRemoveText("Ben", "playing")).toBe(
      `${isolatePlayerName("Ben")} entfernen? ${isolatePlayerName("Ben")} scheidet aus der Partie aus. Das lässt sich nicht rückgängig machen.`,
    );
    expect(confirmRemoveText("Ben", "lobby")).toBe(
      `${isolatePlayerName("Ben")} entfernen? Der Platz wird frei, ${isolatePlayerName("Ben")} kann neu beitreten.`,
    );
    expect(confirmTransferText("Cleo")).toContain(`${isolatePlayerName("Cleo")} zum Host machen?`);
    expect(genitive("Moritz")).toBe("Moritz'");
    expect(genitive("Ben")).toBe("Bens");
    expect(nameWithMark("Ben", true)).toBe("Ben (entfernt)");
    expect(nameWithMark("Ben", false)).toBe("Ben");
  });
});
