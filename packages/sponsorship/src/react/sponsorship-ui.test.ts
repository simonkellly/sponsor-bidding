import { describe, expect, test } from "vitest"
import {
  competitionPropertyStatusLabel,
  displayAuctionPriceCents,
  formatAuctionTablePrice,
  proxyDirectBidCopy,
  proxyMaxBidCopy,
} from "./sponsorship-ui"

describe("sponsorship UI behavior parity", () => {
  test("competition property labels preserve resolved sponsor status", () => {
    expect(competitionPropertyStatusLabel("sponsor", "Example Sponsor")).toBe(
      "Example Sponsor"
    )
    expect(competitionPropertyStatusLabel("bidding")).toBe(
      "Bidding in progress"
    )
    expect(competitionPropertyStatusLabel("not_offered")).toBe("Not Offered")
    expect(competitionPropertyStatusLabel("none")).toBe("No Sponsor")
  })

  test("auction price uses settlement when closed and visible price while open", () => {
    expect(
      displayAuctionPriceCents({
        framework: "vickrey",
        state: "closed",
        startPriceCents: 1_000,
        currentPriceCents: 5_000,
        settlementAmountCents: 3_000,
      })
    ).toBe(3_000)
    expect(
      displayAuctionPriceCents({
        framework: "ebay_proxy",
        state: "active",
        startPriceCents: 1_000,
        currentPriceCents: 2_000,
      })
    ).toBe(2_000)
    expect(
      displayAuctionPriceCents({
        framework: "ebay_proxy",
        state: "active",
        startPriceCents: 1_000,
      })
    ).toBe(1_000)
  })

  test("closed sealed auction tables label the winning price", () => {
    expect(
      formatAuctionTablePrice({
        framework: "first_sealed",
        state: "closed",
        startPriceCents: 1_000,
        settlementAmountCents: 4_000,
      })
    ).toEqual({ amountCents: 4_000, showWinningBidLabel: true })
  })

  test("proxy direct bid copy distinguishes winning, outbid, and first bids", () => {
    expect(proxyDirectBidCopy("winning").title).toContain("Raise")
    expect(proxyDirectBidCopy("not_winning").title).toContain("Counter")
    expect(proxyDirectBidCopy(undefined).title).toBe("Place bid")
  })

  test("proxy maximum copy distinguishes setting and increasing", () => {
    expect(proxyMaxBidCopy(undefined).title).toBe("Set max bid")
    expect(proxyMaxBidCopy(5_000).title).toBe("Increase max bid")
  })
})
