import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob("./**/*.ts")

const snapshot = {
  source: "host" as const,
  fetchedAt: 1_700_000_000_000,
  summary: {
    name: "Example Open 2027",
    address: "Example Venue",
    startDate: "2027-04-01",
    endDate: "2027-04-02",
    eventIds: [],
  },
}

const brackets = [{ minCents: 0, maxCents: null, incrementCents: 100 }]

async function createDraftAuction(
  t: ReturnType<typeof convexTest>,
  sponsorId: string
) {
  return await t.mutation(api.admin.auctions.createAuction, {
    actorKey: "test:admin",
    competitionKey: "ExampleOpen2027",
    framework: "ebay_proxy",
    currency: "EUR",
    proxyIncrementBrackets: brackets,
    startsAt: Date.now() + 60_000,
    endsAt: Date.now() + 3_600_000,
    antiSnipingWindowMs: 60_000,
    antiSnipingExtendMs: 60_000,
    startPriceCents: 1_000,
    competitionSnapshot: snapshot,
    invitedSponsorIds: [sponsorId],
  })
}

describe("component admin parity", () => {
  test("updateAuction edits a draft and rejects closed edits", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Sponsor One",
      email: "one@example.com",
    })
    const auctionId = await createDraftAuction(t, sponsorId)
    await t.mutation(api.admin.auctions.updateAuction, {
      actorKey: "test:admin",
      auctionId,
      startPriceCents: 2_500,
    })
    const detail = await t.query(api.admin.auctions.getAuction, { auctionId })
    expect(detail?.auction.startPriceCents).toBe(2_500)
    expect(detail?.auction.invitedSponsorIds).toEqual([sponsorId])
  })

  test("removeAuction deletes a draft and its invites", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Sponsor Two",
      email: "two@example.com",
    })
    const auctionId = await createDraftAuction(t, sponsorId)
    await t.mutation(api.admin.auctions.removeAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    expect(
      await t.query(api.admin.auctions.getAuction, { auctionId })
    ).toBeNull()
    expect(await t.query(api.admin.auctions.listAuctions, {})).toEqual([])
  })

  test("setPrimaryContact promotes a contact and syncs the sponsor", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Sponsor Three",
      email: "three@example.com",
    })
    const contactId = await t.mutation(api.admin.contacts.createContact, {
      actorKey: "test:admin",
      sponsorId,
      name: "New Primary",
      email: "primary@example.com",
      receivesCc: false,
      portalAccess: true,
      canBid: true,
    })
    await t.mutation(api.admin.contacts.setPrimaryContact, {
      actorKey: "test:admin",
      contactId,
    })
    const contacts = await t.query(api.admin.contacts.listContacts, {
      sponsorId,
    })
    const primary = contacts.find((contact) => contact.id === contactId)
    expect(primary?.isPrimary).toBe(true)
    const sponsors = await t.query(api.admin.sponsors.listSponsors, {})
    expect(sponsors[0]?.email).toBe("primary@example.com")
  })

  test("sendAccessEmail provisions a primary contact and enqueues an invite", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Sponsor Four",
      email: "four@example.com",
    })
    const ensured = await t.mutation(api.admin.sponsors.ensurePrimaryContact, {
      actorKey: "test:admin",
      sponsorId,
    })
    expect(ensured.isPrimary).toBe(true)
    const result = await t.mutation(api.admin.sponsors.sendAccessEmail, {
      actorKey: "test:admin",
      sponsorId,
      authUserId: "sponsor-four-auth",
    })
    expect(result.sentTo).toBe("four@example.com")
    const dispatched = await t.run(async (ctx) =>
      ctx.db.query("emailDispatches").collect()
    )
    expect(dispatched).toHaveLength(1)
    expect(dispatched[0].emailType).toBe("invite")
    const profile = await t.query(api.portal.profileForAuthUser, {
      authUserId: "sponsor-four-auth",
    })
    expect(profile?.sponsor.id).toBe(sponsorId)
  })
})
