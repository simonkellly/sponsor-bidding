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

describe("sponsor and contact behavior parity", () => {
  test("create sponsor inserts a primary contact with normalized identity", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "  Example Sponsor  ",
      email: "Owner@Example.COM",
    })
    const contacts = await t.query(api.admin.contacts.listContacts, {
      sponsorId,
    })
    expect(contacts).toEqual([
      expect.objectContaining({
        name: "Example Sponsor",
        email: "Owner@Example.COM",
        isPrimary: true,
        canBid: true,
      }),
    ])
  })

  test("duplicate normalized sponsor and contact emails are rejected", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "Duplicate")
    await expect(
      t.mutation(api.admin.sponsors.createSponsor, {
        actorKey: "test:admin",
        name: "Duplicate Two",
        email: "DUPLICATE@example.com",
      })
    ).rejects.toThrow("already exists")
    await expect(
      t.mutation(api.admin.contacts.createContact, {
        actorKey: "test:admin",
        sponsorId,
        name: "Duplicate Contact",
        email: "DUPLICATE@example.com",
        receivesCc: false,
        portalAccess: false,
        canBid: false,
      })
    ).rejects.toThrow("already exists")
  })

  test("invalid sponsor and contact emails are rejected", async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.admin.sponsors.createSponsor, {
        actorKey: "test:admin",
        name: "Invalid Sponsor",
        email: "not-an-email",
      })
    ).rejects.toThrow("valid sponsor email")
    const sponsorId = await createTestSponsor(t, "ValidOwner")
    await expect(
      t.mutation(api.admin.contacts.createContact, {
        actorKey: "test:admin",
        sponsorId,
        name: "Invalid Contact",
        email: "also-invalid",
        receivesCc: false,
        portalAccess: false,
        canBid: false,
      })
    ).rejects.toThrow("valid contact email")
  })

  test("sponsor updates keep the primary contact synchronized", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "Sync")
    await t.mutation(api.admin.sponsors.updateSponsor, {
      actorKey: "test:admin",
      sponsorId,
      name: "Updated Company",
      email: "Updated@Example.com",
    })
    const contacts = await t.query(api.admin.contacts.listContacts, {
      sponsorId,
    })
    expect(contacts[0]).toMatchObject({
      name: "Updated Company",
      email: "Updated@Example.com",
      isPrimary: true,
    })
  })

  test("primary contacts cannot be archived", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "PrimaryArchive")
    const [primary] = await t.query(api.admin.contacts.listContacts, {
      sponsorId,
    })
    await expect(
      t.mutation(api.admin.contacts.updateContact, {
        actorKey: "test:admin",
        contactId: primary.id,
        active: false,
      })
    ).rejects.toThrow("primary")
  })

  test("contacts cannot be unarchived while their sponsor is archived", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ArchivedOwner")
    const contactId = await t.mutation(api.admin.contacts.createContact, {
      actorKey: "test:admin",
      sponsorId,
      name: "Secondary",
      email: "secondary-archive@example.com",
      receivesCc: false,
      portalAccess: false,
      canBid: false,
    })
    await t.mutation(api.admin.contacts.updateContact, {
      actorKey: "test:admin",
      contactId,
      active: false,
    })
    await t.mutation(api.admin.sponsors.updateSponsor, {
      actorKey: "test:admin",
      sponsorId,
      active: false,
    })
    await expect(
      t.mutation(api.admin.contacts.updateContact, {
        actorKey: "test:admin",
        contactId,
        active: true,
      })
    ).rejects.toThrow("sponsor is archived")
  })

  test("archiving a sponsor invalidates bids and recomputes the proxy leader", async () => {
    const t = convexTest(schema, modules)
    const firstId = await createTestSponsor(t, "ArchiveBidOne")
    const secondId = await createTestSponsor(t, "ArchiveBidTwo")
    const auctionId = await createTestAuction(t, [firstId, secondId])
    await activateTestAuction(t, auctionId)
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-ArchiveBidOne",
      auctionId,
      maxAmountCents: 5_000,
    })
    await t.mutation(api.portal.placeOrUpdateProxyMaxBidForAuthUser, {
      authUserId: "auth-ArchiveBidTwo",
      auctionId,
      maxAmountCents: 3_000,
    })
    await t.mutation(api.admin.sponsors.updateSponsor, {
      actorKey: "test:admin",
      sponsorId: firstId,
      active: false,
    })
    const detail = await t.query(api.admin.auctions.getAuction, { auctionId })
    expect(detail?.auction.currentLeaderSponsorId).toBe(secondId)
    expect(detail?.auction.currentPriceCents).toBe(1_000)
    expect(
      detail?.sponsorOutcomes.find((row) => row.sponsorId === firstId)
        ?.validBidCount
    ).toBe(0)
    expect(
      await t.query(api.admin.contacts.listContacts, { sponsorId: firstId })
    ).toEqual([expect.objectContaining({ active: false, portalAccess: false })])
  })
})

describe("auction management and property status parity", () => {
  test("create stores a draft snapshot and update edits draft fields", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "Manage")
    const auctionId = await createTestAuction(t, [sponsorId])
    await t.mutation(api.admin.auctions.updateAuction, {
      actorKey: "test:admin",
      auctionId,
      framework: "vickrey",
      startPriceCents: 2_000,
    })
    expect(
      await t.query(api.admin.auctions.getAuction, { auctionId })
    ).toMatchObject({
      auction: {
        state: "draft",
        framework: "vickrey",
        startPriceCents: 2_000,
        competitionSnapshot: { summary: { name: "Example Open 2027" } },
      },
    })
  })

  test("non-positive anti-sniping settings are rejected", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "NegativeSniping")
    await expect(
      createTestAuction(t, [sponsorId], { antiSnipingWindowMs: -1 })
    ).rejects.toThrow("positive durations")
    await expect(
      createTestAuction(t, [sponsorId], { antiSnipingWindowMs: 0 })
    ).rejects.toThrow("positive durations")
  })

  test("opening prices below one currency unit are rejected", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "MinimumPrice")
    await expect(
      createTestAuction(t, [sponsorId], { startPriceCents: 99 })
    ).rejects.toThrow("at least 1.00")
  })

  test("empty invite lists and invalid dates are rejected", async () => {
    const t = convexTest(schema, modules)
    await expect(createTestAuction(t, [])).rejects.toThrow(
      "at least one sponsor"
    )
    const sponsorId = await createTestSponsor(t, "InvalidDate")
    await expect(
      createTestAuction(t, [sponsorId], { startsAt: Number.NaN })
    ).rejects.toThrow("valid dates")
  })

  test("draft auctions can be removed but active auctions cannot", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "Remove")
    const draftId = await createTestAuction(t, [sponsorId], {
      competitionKey: "RemoveDraft",
    })
    await t.mutation(api.admin.auctions.removeAuction, {
      actorKey: "test:admin",
      auctionId: draftId,
    })
    expect(
      await t.query(api.admin.auctions.getAuction, { auctionId: draftId })
    ).toBeNull()
    const activeId = await createTestAuction(t, [sponsorId], {
      competitionKey: "RemoveActive",
    })
    await activateTestAuction(t, activeId)
    await expect(
      t.mutation(api.admin.auctions.removeAuction, {
        actorKey: "test:admin",
        auctionId: activeId,
      })
    ).rejects.toThrow("draft or scheduled")
  })

  test("manual property overrides take precedence and clearing restores auction state", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "Override")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "OverrideCompetition",
    })
    await activateTestAuction(t, auctionId)
    expect(
      await t.query(api.admin.competitions.getCompetitionSponsorshipStatus, {
        competitionKey: "OverrideCompetition",
      })
    ).toMatchObject({ status: "bidding", source: "auction" })
    await t.mutation(api.admin.competitions.setCompetitionSponsorshipOverride, {
      actorKey: "test:admin",
      competitionKey: "OverrideCompetition",
      status: "sponsor",
      sponsorId,
    })
    expect(
      await t.query(api.admin.competitions.getCompetitionSponsorshipStatus, {
        competitionKey: "OverrideCompetition",
      })
    ).toMatchObject({ status: "sponsor", source: "manual", sponsorId })
    await t.mutation(api.admin.competitions.setCompetitionSponsorshipOverride, {
      actorKey: "test:admin",
      competitionKey: "OverrideCompetition",
      status: null,
    })
    expect(
      await t.query(api.admin.competitions.getCompetitionSponsorshipStatus, {
        competitionKey: "OverrideCompetition",
      })
    ).toMatchObject({ status: "bidding", source: "auction" })
  })
})
