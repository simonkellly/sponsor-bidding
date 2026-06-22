import {
  isProxyAuctionFramework,
  type SponsorshipAuctionFramework,
} from "./auction-framework"
import type { AuctionState } from "./visibility"

export type SponsorBidStatus =
  | "winning"
  | "not_winning"
  | "winner"
  | "not_winner"
  | "bid_submitted"
  | "no_bid_submitted"

interface AuctionSlice<TSponsorId extends string> {
  framework: SponsorshipAuctionFramework
  state: AuctionState
  currentLeaderSponsorId?: TSponsorId
  winnerSponsorId?: TSponsorId
}

export function resolveSponsorBidStatus<TSponsorId extends string>(input: {
  auction: AuctionSlice<TSponsorId>
  sponsorId: TSponsorId
  hasSponsorValidBid: boolean
}): SponsorBidStatus | undefined {
  const { auction, sponsorId, hasSponsorValidBid } = input

  if (auction.state !== "active" && auction.state !== "closed") {
    return undefined
  }

  if (isProxyAuctionFramework(auction.framework)) {
    return resolveProxyBidStatus(auction, sponsorId, hasSponsorValidBid)
  }

  return resolveSealedBidStatus(auction, sponsorId, hasSponsorValidBid)
}

function resolveProxyBidStatus<TSponsorId extends string>(
  auction: AuctionSlice<TSponsorId>,
  sponsorId: TSponsorId,
  hasSponsorValidBid: boolean
): SponsorBidStatus {
  if (auction.state === "active") {
    if (!hasSponsorValidBid) {
      return "no_bid_submitted"
    }
    return auction.currentLeaderSponsorId === sponsorId
      ? "winning"
      : "not_winning"
  }

  return auction.winnerSponsorId === sponsorId ? "winner" : "not_winner"
}

function resolveSealedBidStatus<TSponsorId extends string>(
  auction: AuctionSlice<TSponsorId>,
  sponsorId: TSponsorId,
  hasSponsorValidBid: boolean
): SponsorBidStatus {
  if (auction.state === "active") {
    return hasSponsorValidBid ? "bid_submitted" : "no_bid_submitted"
  }

  if (!hasSponsorValidBid) {
    return "no_bid_submitted"
  }

  return auction.winnerSponsorId === sponsorId ? "winner" : "not_winner"
}

export function shouldSkipAuctionActiveReminder<
  TSponsorId extends string,
>(input: {
  auction: AuctionSlice<TSponsorId>
  sponsorId: TSponsorId
  hasSponsorValidBid: boolean
}): boolean {
  const status = resolveSponsorBidStatus(input)
  return status === "bid_submitted" || status === "winning"
}
