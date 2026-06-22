import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"
import {
  activateTestAuction,
  createTestAuction,
  createTestSponsor,
} from "./testSupport"

const modules = import.meta.glob("./**/*.ts")

async function proxyFixture(options: { endsAt?: number } = {}) {
  const t = convexTest(schema, modules)
  const firstId = await createTestSponsor(t, "BidFirst")
  const secondId = await createTestSponsor(t, "BidSecond")
  const auctionId = await createTestAuction(t, [firstId, secondId], {
    competitionKey: `Proxy-${String(Math.random())}`,
    endsAt: options.endsAt,
  })
  await activateTestAuction(t, auctionId)
  return { t, firstId, secondId, auctionId }
}

describe("proxy bid placement parity", () => {
  test("rejects below-minimum direct and maximum bids", async () => {
    const { t, auctionId } = await proxyFixture()
    await expect(
      t.mutation(api.portal.placeBidForAuthUser, {
        authUserId: "auth-BidFirst",
        auctionId,
        amountCents: 999,
      })
    ).rejects.toThrow("minimum")
    await expect(
      t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
        authUserId: "auth-BidFirst",
        auctionId,
        maxAmountCents: 999,
      })
    ).rejects.toThrow("minimum")
  })

  test("first max bid keeps the opening price and later bids use increments", async () => {
    const { t, auctionId } = await proxyFixture()
    expect(
      await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
        authUserId: "auth-BidFirst",
        auctionId,
        maxAmountCents: 5_000,
      })
    ).toMatchObject({ currentPriceCents: 1_000 })
    expect(
      await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
        authUserId: "auth-BidSecond",
        auctionId,
        maxAmountCents: 3_000,
      })
    ).toMatchObject({ currentPriceCents: 3_100 })
  })

  test("raising the incumbent maximum silently preserves visible history", async () => {
    const { t, auctionId } = await proxyFixture()
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 5_000,
    })
    const before = await t.run((ctx) => ctx.db.query("bidEvents").collect())
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 7_000,
    })
    const after = await t.run((ctx) => ctx.db.query("bidEvents").collect())
    expect(after).toHaveLength(before.length)
  })

  test("challenger bids collapse to the resolved automatic counter-price", async () => {
    const { t, auctionId, firstId } = await proxyFixture()
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 5_000,
    })
    await t.mutation(api.portal.placeBidForAuthUser, {
      authUserId: "auth-BidSecond",
      auctionId,
      amountCents: 2_000,
    })
    const detail = await t.query(api.portal.getAuctionForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
    })
    expect(detail?.auction.currentPriceCents).toBe(2_100)
    expect(detail?.auction.sponsorBidStatus).toBe("winning")
    expect(detail?.events.at(-1)).toMatchObject({
      isAuto: true,
      amountCents: 2_100,
      sponsorLabel: "You",
    })
    expect(JSON.stringify(detail)).not.toContain(firstId)
  })

  test("equal maximum ties stay with the sponsor who set that maximum first", async () => {
    const { t, auctionId, firstId } = await proxyFixture()
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 5_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidSecond",
      auctionId,
      maxAmountCents: 5_000,
    })
    expect(
      (await t.query(api.admin.auctions.getAuction, { auctionId }))?.auction
        .currentLeaderSponsorId
    ).toBe(firstId)
  })

  test("anti-sniping extends the close and outbid email context", async () => {
    const now = Date.now()
    const { t, auctionId } = await proxyFixture({ endsAt: now + 30_000 })
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing auction")
      await ctx.db.patch("auctions", id, { antiSnipingWindowMs: 0 })
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 2_000,
    })
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing auction")
      await ctx.db.patch("auctions", id, { antiSnipingWindowMs: 60_000 })
    })
    const result = await t.mutation(
      api.portal.placeOrUpdateProxyMaxBidForAuthUser,
      {
        authUserId: "auth-BidSecond",
        auctionId,
        maxAmountCents: 3_000,
      }
    )
    expect(result.extendedEndsAt).toBeGreaterThan(now + 30_000)
    const outbid = await t.run(async (ctx) =>
      (await ctx.db.query("emailDispatches").collect()).find(
        (row) => row.emailType === "auction_ebay_outbid"
      )
    )
    expect(outbid?.context?.endsAt).toBe(result.extendedEndsAt)
  })

  test("outbid notices are throttled per auction and sponsor", async () => {
    const { t, auctionId } = await proxyFixture()
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 2_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidSecond",
      auctionId,
      maxAmountCents: 3_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidFirst",
      auctionId,
      maxAmountCents: 4_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-BidSecond",
      auctionId,
      maxAmountCents: 5_000,
    })
    const notices = await t.run(async (ctx) =>
      (await ctx.db.query("emailDispatches").collect()).filter(
        (row) => row.emailType === "auction_ebay_outbid"
      )
    )
    expect(notices).toHaveLength(2)
  })
})

describe("bid resolution past the former 1,000-intent cap", () => {
  test("closure reflects canonical standings regardless of raw intent volume", async () => {
    const t = convexTest(schema, modules)
    const aId = await createTestSponsor(t, "ScaleA")
    const bId = await createTestSponsor(t, "ScaleB")
    const auctionId = await createTestAuction(t, [aId, bId], {
      competitionKey: `Scale-${String(Math.random())}`,
    })
    await activateTestAuction(t, auctionId)
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-ScaleA",
      auctionId,
      maxAmountCents: 2_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-ScaleB",
      auctionId,
      maxAmountCents: 5_000,
    })
    // Flood the append-only intent log far past the old 1,000-row read cap with
    // earlier-timestamped history that the money path must ignore in favour of
    // the canonical per-sponsor standings.
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      const sponsor = ctx.db.normalizeId("sponsors", aId)
      if (id === null || sponsor === null) throw new Error("missing fixture")
      for (let index = 0; index < 1_100; index++) {
        await ctx.db.insert("bidIntents", {
          auctionId: id,
          sponsorId: sponsor,
          mode: "proxy",
          amountCents: 1_500,
          maxAmountCents: 1_500,
          isValid: true,
          createdAt: index + 1,
        })
      }
    })
    const intentCount = await t.run(
      async (ctx) => (await ctx.db.query("bidIntents").collect()).length
    )
    expect(intentCount).toBeGreaterThan(1_000)
    const result = await t.mutation(api.admin.auctions.closeAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    expect(result.winnerSponsorId).toBe(bId)
    expect(result.settlementAmountCents).toBe(2_100)
  })
})

describe("sealed bid placement and closure parity", () => {
  for (const framework of ["first_sealed", "vickrey"] as const) {
    test(`${framework} accepts replacement bids while rejecting proxy max`, async () => {
      const t = convexTest(schema, modules)
      const firstId = await createTestSponsor(t, `SealedFirst-${framework}`)
      const secondId = await createTestSponsor(t, `SealedSecond-${framework}`)
      const auctionId = await createTestAuction(t, [firstId, secondId], {
        competitionKey: `Sealed-${framework}`,
        framework,
      })
      await activateTestAuction(t, auctionId)
      await expect(
        t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
          authUserId: `auth-SealedFirst-${framework}`,
          auctionId,
          maxAmountCents: 5_000,
        })
      ).rejects.toThrow("Enter a bid amount")
      await t.mutation(api.portal.placeBidForAuthUser, {
        authUserId: `auth-SealedFirst-${framework}`,
        auctionId,
        amountCents: 5_000,
      })
      await t.mutation(api.portal.placeBidForAuthUser, {
        authUserId: `auth-SealedFirst-${framework}`,
        auctionId,
        amountCents: 4_000,
      })
      await t.mutation(api.portal.placeBidForAuthUser, {
        authUserId: `auth-SealedSecond-${framework}`,
        auctionId,
        amountCents: 3_000,
      })
      const result = await t.mutation(api.admin.auctions.closeAuction, {
        actorKey: "test:admin",
        auctionId,
      })
      expect(result).toEqual({
        winnerSponsorId: firstId,
        settlementAmountCents: framework === "vickrey" ? 3_000 : 4_000,
      })
    })
  }
})
