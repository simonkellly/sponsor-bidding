import type { AuctionState } from "./visibility"

interface StartTargetInput {
  state: AuctionState
  startsAt: number
  now: number
}

export function resolveAuctionStartTargetState(
  input: StartTargetInput
): "active" | "scheduled" | "noop" {
  if (input.state === "active") {
    return "noop"
  }
  if (input.state === "scheduled" && input.startsAt > input.now) {
    return "noop"
  }
  return input.startsAt > input.now ? "scheduled" : "active"
}
