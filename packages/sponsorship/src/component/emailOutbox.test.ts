import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"
import { EBAY_DE_EUR_INCREMENT_BRACKETS } from "../domain/bidding"

const modules = import.meta.glob("./**/*.ts")

describe("component email outbox", () => {
  test("deduplicates lifecycle mail and retries failed delivery", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Example Sponsor",
      email: "sponsor@example.com",
      authUserId: "auth-user-1",
    })
    const now = Date.now()
    const auctionId = await t.mutation(api.admin.auctions.createAuction, {
      actorKey: "test:admin",
      competitionKey: "ExampleOpen2027",
      framework: "ebay_proxy",
      currency: "EUR",
      proxyIncrementBrackets: EBAY_DE_EUR_INCREMENT_BRACKETS,
      startsAt: now + 60 * 60_000,
      endsAt: now + 2 * 60 * 60_000,
      antiSnipingWindowMs: 5 * 60_000,
      antiSnipingExtendMs: 5 * 60_000,
      startPriceCents: 10_000,
      competitionSnapshot: {
        source: "manual",
        fetchedAt: now,
        summary: {
          name: "Example Open 2027",
          address: "Example Venue",
          startDate: "2027-01-02",
          endDate: "2027-01-03",
          eventIds: ["333"],
        },
      },
      invitedSponsorIds: [sponsorId],
    })

    await t.mutation(api.admin.auctions.publishAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    await t.mutation(api.admin.auctions.publishAuction, {
      actorKey: "test:admin",
      auctionId,
    })

    const claimed = await t.mutation(api.emailOutbox.claim, {
      now,
      limit: 10,
    })
    expect(claimed).toHaveLength(1)
    expect(claimed[0].emailType).toBe("auction_scheduled")
    expect(claimed[0].recipientEmail).toBe("sponsor@example.com")

    await t.mutation(api.emailOutbox.fail, {
      dispatchId: claimed[0].id,
      processingToken: claimed[0].processingToken,
      message: "Temporary provider error",
    })
    expect(await t.mutation(api.emailOutbox.claim, { now, limit: 10 })).toEqual(
      []
    )
    const retried = await t.mutation(api.emailOutbox.claim, {
      now: now + 5 * 60_000,
      limit: 10,
    })
    expect(retried).toHaveLength(1)
    expect(retried[0].attempts).toBe(2)
  })

  test("closure enqueues one host-owned finance invoice", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Winner",
      email: "winner@example.com",
      authUserId: "winner-auth",
    })
    const now = Date.now()
    const auctionId = await t.mutation(api.admin.auctions.createAuction, {
      actorKey: "test:admin",
      competitionKey: "FinanceOpen2027",
      framework: "first_sealed",
      currency: "EUR",
      proxyIncrementBrackets: EBAY_DE_EUR_INCREMENT_BRACKETS,
      startsAt: now - 60_000,
      endsAt: now + 60_000,
      antiSnipingWindowMs: 60_000,
      antiSnipingExtendMs: 60_000,
      startPriceCents: 1_000,
      competitionSnapshot: {
        source: "host",
        fetchedAt: now,
        summary: {
          name: "Finance Open 2027",
          address: "Venue",
          startDate: "2027-01-01",
          endDate: "2027-01-02",
          eventIds: [],
        },
      },
      invitedSponsorIds: [sponsorId],
    })
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing fixture")
      await ctx.db.patch("auctions", id, { state: "active" })
    })
    await t.mutation(api.portal.placeBidForAuthUser, {
      authUserId: "winner-auth",
      auctionId,
      amountCents: 2_000,
    })
    await t.mutation(api.admin.auctions.closeAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    const rows = await t.run((ctx) => ctx.db.query("emailDispatches").collect())
    const invoices = rows.filter((row) => row.emailType === "internal_invoice")
    expect(invoices).toHaveLength(1)
    expect(invoices[0].audience).toBe("finance")
    expect(invoices[0].context).toMatchObject({
      competitionName: "Finance Open 2027",
      settlementAmountCents: 2_000,
      winnerSponsorName: "Winner",
    })
  })

  test("stale workers cannot complete or fail a newer processing lease", async () => {
    const t = convexTest(schema, modules)
    await t.run(async (ctx) => {
      await ctx.db.insert("emailDispatches", {
        dedupKey: "lease-test",
        emailType: "invite",
        audience: "sponsor",
        recipientEmail: "lease@example.com",
        subject: "Subject",
        message: "Message",
        status: "pending",
        attempts: 0,
        createdAt: 1,
      })
    })
    const first = (
      await t.mutation(api.emailOutbox.claim, { now: 1, limit: 1 })
    )[0]
    const second = (
      await t.mutation(api.emailOutbox.claim, {
        now: 11 * 60_000,
        limit: 1,
      })
    )[0]
    await t.mutation(api.emailOutbox.complete, {
      dispatchId: first.id,
      processingToken: first.processingToken,
      emailId: "stale",
    })
    await t.mutation(api.emailOutbox.fail, {
      dispatchId: first.id,
      processingToken: first.processingToken,
      message: "stale failure",
    })
    const during = await t.run((ctx) =>
      ctx.db.query("emailDispatches").unique()
    )
    expect(during?.status).toBe("processing")
    expect(during?.processingToken).toBe(second.processingToken)
    await t.mutation(api.emailOutbox.complete, {
      dispatchId: second.id,
      processingToken: second.processingToken,
      emailId: "current",
    })
    expect(
      await t.run(
        async (ctx) => (await ctx.db.query("emailDispatches").unique())?.status
      )
    ).toBe("sent")
  })

  test("terminal failures are never reclaimed", async () => {
    const t = convexTest(schema, modules)
    await t.run(async (ctx) => {
      await ctx.db.insert("emailDispatches", {
        dedupKey: "terminal-test",
        emailType: "invite",
        audience: "sponsor",
        recipientEmail: "terminal@example.com",
        subject: "Subject",
        message: "Message",
        status: "pending",
        attempts: 7,
        createdAt: 1,
      })
    })
    const claimed = (
      await t.mutation(api.emailOutbox.claim, { now: 1, limit: 1 })
    )[0]
    await t.mutation(api.emailOutbox.fail, {
      dispatchId: claimed.id,
      processingToken: claimed.processingToken,
      message: "terminal",
    })
    expect(
      await t.mutation(api.emailOutbox.claim, {
        now: Number.MAX_SAFE_INTEGER,
        limit: 1,
      })
    ).toEqual([])
  })
})
