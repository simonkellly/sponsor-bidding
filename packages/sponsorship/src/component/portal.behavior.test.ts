import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"
import {
  activateTestAuction,
  createTestAuction,
  createTestSponsor,
  testSnapshot,
} from "./testSupport"

const modules = import.meta.glob("./**/*.ts")

describe("sponsor portal visibility and permission parity", () => {
  test("primary contact permissions remain authoritative", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "PrimaryPermissions")
    const [primary] = await t.query(api.admin.contacts.listContacts, {
      sponsorId,
    })
    await t.mutation(api.admin.contacts.updateContact, {
      actorKey: "test:admin",
      contactId: primary.id,
      canBid: false,
    })
    const profile = await t.query(api.portal.profileForAuthUser, {
      authUserId: "auth-PrimaryPermissions",
    })
    expect(profile?.permissions.canBid).toBe(false)

    await t.mutation(api.admin.contacts.updateContact, {
      actorKey: "test:admin",
      contactId: primary.id,
      portalAccess: false,
    })
    expect(
      await t.query(api.portal.profileForAuthUser, {
        authUserId: "auth-PrimaryPermissions",
      })
    ).toBeNull()
  })

  test("draft auctions stay hidden and visible auctions require an invite", async () => {
    const t = convexTest(schema, modules)
    const invitedId = await createTestSponsor(t, "VisibleInvited")
    await createTestSponsor(t, "VisibleOther")
    const auctionId = await createTestAuction(t, [invitedId], {
      competitionKey: "VisibilityAuction",
    })
    expect(
      await t.query(api.portal.listAuctionsForAuthUser, {
        authUserId: "auth-VisibleInvited",
      })
    ).toEqual([])
    await activateTestAuction(t, auctionId)
    expect(
      await t.query(api.portal.listAuctionsForAuthUser, {
        authUserId: "auth-VisibleInvited",
      })
    ).toHaveLength(1)
    expect(
      await t.query(api.portal.getAuctionForAuthUser, {
        authUserId: "auth-VisibleOther",
        auctionId,
      })
    ).toBeNull()
  })

  test("contacts without bidding permission cannot place bids", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "NoBidOwner")
    await t.mutation(api.admin.contacts.createContact, {
      actorKey: "test:admin",
      sponsorId,
      name: "Read only",
      email: "readonly@example.com",
      authUserId: "auth-readonly",
      receivesCc: false,
      portalAccess: true,
      canBid: false,
    })
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "NoBidAuction",
    })
    await activateTestAuction(t, auctionId)
    await expect(
      t.mutation(api.portal.placeBidForAuthUser, {
        authUserId: "auth-readonly",
        auctionId,
        amountCents: 1_000,
      })
    ).rejects.toThrow("permission")
  })

  test("sealed payloads hide prices, leader identity, strategy, and intent ids", async () => {
    const t = convexTest(schema, modules)
    const firstId = await createTestSponsor(t, "RedactFirst")
    const secondId = await createTestSponsor(t, "RedactSecond")
    const auctionId = await createTestAuction(t, [firstId, secondId], {
      competitionKey: "RedactionAuction",
      framework: "first_sealed",
    })
    await activateTestAuction(t, auctionId)
    await t.mutation(api.portal.placeBidForAuthUser, {
      authUserId: "auth-RedactSecond",
      auctionId,
      amountCents: 5_000,
    })
    const payload = await t.query(api.portal.getAuctionForAuthUser, {
      authUserId: "auth-RedactFirst",
      auctionId,
    })
    expect(payload?.auction.currentPriceCents).toBeUndefined()
    expect(payload?.auction.minimumNextBidCents).toBe(1_000)
    expect(payload?.events).toEqual([])
    const serialized = JSON.stringify(payload)
    expect(serialized).not.toContain(secondId)
    expect(serialized).not.toContain("intentId")
    expect(serialized).not.toContain("maxAmountCents")
  })

  test("external bidder labels reveal neither identity nor bidder count", async () => {
    const t = convexTest(schema, modules)
    const viewerId = await createTestSponsor(t, "LabelViewer")
    const secondId = await createTestSponsor(t, "LabelSecond")
    const thirdId = await createTestSponsor(t, "LabelThird")
    const auctionId = await createTestAuction(
      t,
      [viewerId, secondId, thirdId],
      {
        competitionKey: "LabelAuction",
      }
    )
    await activateTestAuction(t, auctionId)
    for (const [authUserId, amountCents] of [
      ["auth-LabelSecond", 1_000],
      ["auth-LabelThird", 1_100],
    ] as const) {
      await t.mutation(api.portal.placeBidForAuthUser, {
        authUserId,
        auctionId,
        amountCents,
      })
    }
    const payload = await t.query(api.portal.getAuctionForAuthUser, {
      authUserId: "auth-LabelViewer",
      auctionId,
    })
    expect(new Set(payload?.events.map((event) => event.sponsorLabel))).toEqual(
      new Set(["Another sponsor"])
    )
  })
})

describe("sponsor-owned competition parity", () => {
  test("manual assignments appear without an auction", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ManualOwner")
    await t.mutation(api.admin.competitions.setCompetitionSponsorshipOverride, {
      actorKey: "test:admin",
      competitionKey: "ManualCompetition",
      status: "sponsor",
      sponsorId,
      snapshot: testSnapshot,
    })
    expect(
      await t.query(api.portal.listSponsorshipsForAuthUser, {
        authUserId: "auth-ManualOwner",
      })
    ).toEqual([
      expect.objectContaining({
        competitionKey: "ManualCompetition",
        acquiredVia: "manual_assignment",
      }),
    ])
  })

  test("closed wins appear while lost auctions do not", async () => {
    const t = convexTest(schema, modules)
    const winnerId = await createTestSponsor(t, "OwnedWinner")
    const loserId = await createTestSponsor(t, "OwnedLoser")
    const auctionId = await createTestAuction(t, [winnerId, loserId], {
      competitionKey: "OwnedCompetition",
      framework: "first_sealed",
    })
    await activateTestAuction(t, auctionId)
    await t.mutation(api.portal.placeBidForAuthUser, {
      authUserId: "auth-OwnedWinner",
      auctionId,
      amountCents: 5_000,
    })
    await t.mutation(api.portal.placeBidForAuthUser, {
      authUserId: "auth-OwnedLoser",
      auctionId,
      amountCents: 3_000,
    })
    await t.mutation(api.admin.auctions.closeAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    expect(
      await t.query(api.portal.listSponsorshipsForAuthUser, {
        authUserId: "auth-OwnedWinner",
      })
    ).toEqual([
      expect.objectContaining({
        competitionKey: "OwnedCompetition",
        acquiredVia: "auction_win",
      }),
    ])
    expect(
      await t.query(api.portal.listSponsorshipsForAuthUser, {
        authUserId: "auth-OwnedLoser",
      })
    ).toEqual([])
  })
})
