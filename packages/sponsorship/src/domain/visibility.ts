import {
  isSealedAuctionFramework,
  type SponsorshipAuctionFramework,
} from "./auction-framework"

export type AuctionState = "draft" | "scheduled" | "active" | "closed"

interface AuctionVisibilityInput {
  state: AuctionState
  framework: SponsorshipAuctionFramework
}

export function isSponsorVisibleAuctionState(state: AuctionState): boolean {
  return state === "scheduled" || state === "active" || state === "closed"
}

export function isBidHistoryVisibleToSponsor(
  auction: AuctionVisibilityInput
): boolean {
  if (isSealedAuctionFramework(auction.framework)) {
    return false
  }
  return auction.state === "active" || auction.state === "closed"
}
