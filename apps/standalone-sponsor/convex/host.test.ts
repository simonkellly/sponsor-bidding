import { convexTest } from "convex-test"
import { afterEach, describe, expect, test, vi } from "vitest"
import { api, internal } from "./_generated/api"
import schema from "./schema"
import { resolveSponsorAuthSecretForBaseUrl as resolveSponsorAuthSecret } from "@si/sponsorship/server/sponsor-auth"
import sponsorshipSchema from "../../../packages/sponsorship/src/component/schema"

const modules = import.meta.glob("./**/*.ts")
const sponsorshipModules = import.meta.glob(
  "../../../packages/sponsorship/src/component/**/*.ts"
)

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("standalone sponsorship host", () => {
  test("production sponsor auth fails closed without a strong secret", () => {
    expect(() =>
      resolveSponsorAuthSecret("https://example.convex.site", undefined)
    ).toThrow("at least 32 characters")
    expect(
      resolveSponsorAuthSecret("http://127.0.0.1:3210", undefined)
    ).toContain("dev-only")
  })
  test("bootstraps only the configured WCA administrator", async () => {
    vi.stubEnv("BOOTSTRAP_WCA_USER_ID", "12345")
    const t = convexTest(schema, modules)

    const bootstrapped = await t.mutation(internal.admins.signInWithWca, {
      wcaUserId: 12345,
      name: "Bootstrap Admin",
      email: "admin@example.org",
    })
    const rejected = await t.mutation(internal.admins.signInWithWca, {
      wcaUserId: 98765,
      name: "Unlisted Admin",
    })

    expect(bootstrapped).not.toBeNull()
    expect(rejected).toBeNull()
  })

  test("prevents disabling the final active administrator", async () => {
    const t = convexTest(schema, modules)
    const seeded = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        wcaUserId: 12345,
        name: "First Admin",
      })
      const administratorId = await ctx.db.insert("administrators", {
        wcaUserId: 12345,
        userId,
        name: "First Admin",
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      return { userId, administratorId }
    })
    const admin = t.withIdentity({ subject: seeded.userId })

    await expect(
      admin.mutation(api.admins.setActive, {
        administratorId: seeded.administratorId,
        active: false,
      })
    ).rejects.toThrow("final active administrator")

    const secondId = await admin.mutation(api.admins.add, {
      wcaUserId: 67890,
      name: "Second Admin",
    })
    await expect(
      admin.mutation(api.admins.setActive, {
        administratorId: secondId,
        active: false,
      })
    ).resolves.toBeNull()
  })

  test("stores manual competitions and retains WCA snapshots on failure", async () => {
    const t = convexTest(schema, modules)
    const userId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", {
        wcaUserId: 12345,
        name: "Competition Admin",
      })
      await ctx.db.insert("administrators", {
        wcaUserId: 12345,
        userId: id,
        name: "Competition Admin",
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      return id
    })
    const admin = t.withIdentity({ subject: userId })
    const manualSummary = {
      name: "Manual Open 2027",
      address: "Dublin",
      startDate: "2027-04-01",
      endDate: "2027-04-02",
      eventIds: ["333"],
    }

    await admin.mutation(api.competitions.createManual, {
      key: "manual-open-2027",
      summary: manualSummary,
    })
    const wcaId = await admin.mutation(internal.competitions.storeWca, {
      wcaCompetitionId: "ExampleOpen2027",
      summary: {
        ...manualSummary,
        name: "Example Open 2027",
      },
    })
    await admin.mutation(internal.competitions.markWcaRefreshError, {
      competitionId: wcaId,
      message: "WCA temporarily unavailable",
    })

    const competitions = await admin.query(api.competitions.list, {})
    expect(competitions).toHaveLength(2)
    expect(
      competitions.find((competition) => competition.id === wcaId)
    ).toMatchObject({
      summary: { name: "Example Open 2027" },
      lastSyncError: "WCA temporarily unavailable",
    })
  })

  test("builds auction snapshots from the host competition", async () => {
    const t = convexTest(schema, modules)
    t.registerComponent("sponsorship", sponsorshipSchema, sponsorshipModules)
    const userId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", {
        wcaUserId: 12345,
        name: "Auction Admin",
      })
      await ctx.db.insert("administrators", {
        wcaUserId: 12345,
        userId: id,
        name: "Auction Admin",
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      return id
    })
    const admin = t.withIdentity({ subject: userId })
    await admin.mutation(api.competitions.createManual, {
      key: "trusted-competition",
      summary: {
        name: "Trusted Competition",
        address: "Dublin",
        startDate: "2027-04-01",
        endDate: "2027-04-02",
        eventIds: ["333"],
      },
    })
    const sponsorId = await admin.mutation(
      api.sponsorship.admin.createSponsor,
      { name: "Example Sponsor", email: "sponsor@example.com" }
    )
    const now = Date.now()
    const auctionId = await admin.mutation(
      api.sponsorship.admin.createAuction,
      {
        competitionKey: "trusted-competition",
        competitionSnapshot: {
          summary: {
            name: "Client supplied spoof",
            address: "",
            startDate: "2020-01-01",
            endDate: "2020-01-02",
            eventIds: [],
          },
          source: "manual",
          fetchedAt: 0,
        },
        framework: "ebay_proxy",
        currency: "EUR",
        proxyIncrementBrackets: [
          { minCents: 0, maxCents: null, incrementCents: 100 },
        ],
        startsAt: now + 60_000,
        endsAt: now + 120_000,
        antiSnipingWindowMs: 60_000,
        antiSnipingExtendMs: 60_000,
        startPriceCents: 1_000,
        invitedSponsorIds: [sponsorId],
      }
    )
    const detail = await admin.query(api.sponsorship.admin.getAuction, {
      auctionId,
    })

    expect(detail?.auction.competitionSnapshot.summary.name).toBe(
      "Trusted Competition"
    )
  })
})
