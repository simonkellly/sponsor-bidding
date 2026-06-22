import { describe, expect, test } from "vitest"
import {
  isAuctionEditDraftDirty,
  toLocalDateTimeInput,
  type AuctionEditDraft,
  type AuctionEditSource,
} from "./auction-edit-draft"

const auction = {
  framework: "ebay_proxy",
  currency: "EUR",
  startPriceCents: 1_500,
  startsAt: Date.UTC(2027, 0, 2, 12),
  endsAt: Date.UTC(2027, 0, 3, 12),
  invitedSponsorIds: ["sponsor-a", "sponsor-b"],
} satisfies AuctionEditSource

function originalDraft(): AuctionEditDraft {
  return {
    framework: auction.framework,
    currency: auction.currency,
    price: "15",
    startsAt: toLocalDateTimeInput(auction.startsAt),
    endsAt: toLocalDateTimeInput(auction.endsAt),
    invitedSponsorIds: auction.invitedSponsorIds,
  }
}

describe("auction edit draft", () => {
  test("recognizes the unchanged draft regardless of invite ordering", () => {
    expect(isAuctionEditDraftDirty(originalDraft(), auction)).toBe(false)
    expect(
      isAuctionEditDraftDirty(
        { ...originalDraft(), invitedSponsorIds: ["sponsor-b", "sponsor-a"] },
        auction
      )
    ).toBe(false)
  })

  test.each([
    { currency: "USD" },
    { price: "16" },
    { startsAt: "2027-01-01T00:00" },
    { invitedSponsorIds: ["sponsor-a"] },
  ])("recognizes a changed draft", (change) => {
    expect(
      isAuctionEditDraftDirty({ ...originalDraft(), ...change }, auction)
    ).toBe(true)
  })
})
