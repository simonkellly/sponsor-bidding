import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob("./**/*.ts")

describe("component sponsor principals", () => {
  test("applies contact portal and bidding permissions", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
      actorKey: "test:admin",
      name: "Example Sponsor",
      email: "owner@example.com",
      authUserId: "owner-auth-id",
    })
    await t.mutation(api.admin.contacts.createContact, {
      actorKey: "test:admin",
      sponsorId,
      name: "Bid Contact",
      email: "bidder@example.com",
      authUserId: "bidder-auth-id",
      receivesCc: true,
      portalAccess: true,
      canBid: false,
    })

    const profile = await t.query(api.portal.profileForAuthUser, {
      authUserId: "bidder-auth-id",
    })
    expect(profile?.sponsor.id).toBe(sponsorId)
    expect(profile?.contact?.email).toBe("bidder@example.com")
    expect(profile?.permissions).toEqual({
      canBid: false,
      portalAccess: true,
      receivesCc: true,
    })

    await t.mutation(api.admin.competitions.setCompetitionSponsorshipOverride, {
      actorKey: "test:admin",
      competitionKey: "ExampleOpen2027",
      status: "sponsor",
      sponsorId,
      snapshot: {
        source: "manual",
        fetchedAt: Date.now(),
        summary: {
          name: "Example Open 2027",
          address: "Example Venue",
          startDate: "2027-04-01",
          endDate: "2027-04-02",
          eventIds: [],
        },
      },
    })
    expect(
      await t.query(api.admin.competitions.getCompetitionSponsorshipStatus, {
        competitionKey: "ExampleOpen2027",
      })
    ).toMatchObject({
      status: "sponsor",
      sponsorId,
      source: "manual",
    })
    expect(
      await t.query(api.portal.listSponsorshipsForAuthUser, {
        authUserId: "bidder-auth-id",
      })
    ).toMatchObject([
      {
        competitionKey: "ExampleOpen2027",
        competitionName: "Example Open 2027",
        acquiredVia: "manual_assignment",
      },
    ])
  })
})
