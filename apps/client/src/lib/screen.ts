import type { RoomView } from "@kapitalist/shared";

export type Screen = "lobby" | "game" | "ended";

/** Which screen to show: display routing only, the server decides the room status. */
export function screenFor(view: Pick<RoomView, "status" | "endReason" | "game">): Screen {
  if (view.endReason !== null) return "ended";
  if (view.status === "lobby" || !view.game) return "lobby";
  return "game";
}
