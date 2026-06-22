import { describe, expect, test } from "vitest"
import type { SponsorshipAuctionFramework } from "./auction-framework"
import type { AuctionState } from "./visibility"
import {
  resolveSponsorBidStatus,
  shouldSkipAuctionActiveReminder,
} from "./sponsor-bid-status"

const sponsorId = "sponsor1"

interface TestAuction {
  framework: SponsorshipAuctionFramework
  state: AuctionState
  currentLeaderSponsorId?: string
  winnerSponsorId?: string
}

function auction(overrides: Partial<TestAuction> = {}): TestAuction {
  return {
    framework: "ebay_proxy",
    state: "active",
    ...overrides,
  }
}

describe("resolveSponsorBidStatus", () => {
  test("proxy active: leader is winning", () => {
    expect(
      resolveSponsorBidStatus({
        auction: auction({
          currentLeaderSponsorId: sponsorId,
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe("winning")
  })

  test("proxy active: non-leader is not winning", () => {
    expect(
      resolveSponsorBidStatus({
        auction: auction({
          currentLeaderSponsorId: "other",
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe("not_winning")
  })

  test("proxy active: sponsor with no valid bid has no-bid status", () => {
    expect(
      resolveSponsorBidStatus({
        auction: auction({
          currentLeaderSponsorId: "other",
        }),
        sponsorId,
        hasSponsorValidBid: false,
      })
    ).toBe("no_bid_submitted")
  })

  test("proxy closed: winner vs not winner", () => {
    expect(
      resolveSponsorBidStatus({
        auction: auction({
          state: "closed",
          winnerSponsorId: sponsorId,
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe("winner")

    expect(
      resolveSponsorBidStatus({
        auction: auction({
          state: "closed",
          winnerSponsorId: "other",
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe("not_winner")
  })

  test("sealed active: bid submitted vs none", () => {
    const sealed = auction({ framework: "first_sealed" })
    expect(
      resolveSponsorBidStatus({
        auction: sealed,
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe("bid_submitted")
    expect(
      resolveSponsorBidStatus({
        auction: sealed,
        sponsorId,
        hasSponsorValidBid: false,
      })
    ).toBe("no_bid_submitted")
  })

  test("draft returns undefined", () => {
    expect(
      resolveSponsorBidStatus({
        auction: auction({ state: "draft" }),
        sponsorId,
        hasSponsorValidBid: false,
      })
    ).toBeUndefined()
  })
})

describe("shouldSkipAuctionActiveReminder", () => {
  test("sealed and vickrey: skip when sponsor has valid bid", () => {
    for (const framework of ["first_sealed", "vickrey"] as const) {
      expect(
        shouldSkipAuctionActiveReminder({
          auction: auction({ framework }),
          sponsorId,
          hasSponsorValidBid: true,
        })
      ).toBe(true)
    }
  })

  test("sealed and vickrey: do not skip without bid", () => {
    for (const framework of ["first_sealed", "vickrey"] as const) {
      expect(
        shouldSkipAuctionActiveReminder({
          auction: auction({ framework }),
          sponsorId,
          hasSponsorValidBid: false,
        })
      ).toBe(false)
    }
  })

  test("proxy: skip when sponsor is current leader", () => {
    expect(
      shouldSkipAuctionActiveReminder({
        auction: auction({
          currentLeaderSponsorId: sponsorId,
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe(true)
  })

  test("proxy: do not skip when outbid even with valid bid", () => {
    expect(
      shouldSkipAuctionActiveReminder({
        auction: auction({
          currentLeaderSponsorId: "other",
        }),
        sponsorId,
        hasSponsorValidBid: true,
      })
    ).toBe(false)
  })
})
