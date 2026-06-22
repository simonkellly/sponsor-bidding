import type { convexTest } from "convex-test"
import { api } from "./_generated/api"

export type SponsorshipTest = ReturnType<typeof convexTest>

export const testSnapshot = {
  source: "host" as const,
  fetchedAt: 1_700_000_000_000,
  summary: {
    name: "Example Open 2027",
    address: "Example Venue",
    startDate: "2027-04-01",
    endDate: "2027-04-02",
    eventIds: ["333"],
  },
}

export const testBrackets = [
  { minCents: 0, maxCents: null, incrementCents: 100 },
]

export async function createTestSponsor(
  t: SponsorshipTest,
  suffix: string,
  options: { authUserId?: string; active?: boolean } = {}
) {
  const sponsorId = await t.mutation(api.admin.sponsors.createSponsor, {
    actorKey: "test:admin",
    name: `Sponsor ${suffix}`,
    email: `${suffix.toLowerCase()}@example.com`,
    authUserId: options.authUserId ?? `auth-${suffix}`,
  })
  if (options.active === false) {
    await t.mutation(api.admin.sponsors.updateSponsor, {
      actorKey: "test:admin",
      sponsorId,
      active: false,
    })
  }
  return sponsorId
}

export async function createTestAuction(
  t: SponsorshipTest,
  sponsorIds: string[],
  options: {
    competitionKey?: string
    framework?: "ebay_proxy" | "first_sealed" | "vickrey"
    startsAt?: number
    endsAt?: number
    antiSnipingWindowMs?: number
    antiSnipingExtendMs?: number
    startPriceCents?: number
  } = {}
) {
  const now = Date.now()
  return await t.mutation(api.admin.auctions.createAuction, {
    actorKey: "test:admin",
    competitionKey: options.competitionKey ?? `Competition-${String(now)}`,
    framework: options.framework ?? "ebay_proxy",
    currency: "EUR",
    proxyIncrementBrackets: testBrackets,
    startsAt: options.startsAt ?? now - 60_000,
    endsAt: options.endsAt ?? now + 3_600_000,
    antiSnipingWindowMs: options.antiSnipingWindowMs ?? 60_000,
    antiSnipingExtendMs: options.antiSnipingExtendMs ?? 60_000,
    startPriceCents: options.startPriceCents ?? 1_000,
    competitionSnapshot: testSnapshot,
    invitedSponsorIds: sponsorIds,
  })
}

export async function activateTestAuction(
  t: SponsorshipTest,
  auctionId: string
) {
  await t.run(async (ctx) => {
    const id = ctx.db.normalizeId("auctions", auctionId)
    if (id === null) throw new Error("Auction not found")
    await ctx.db.patch("auctions", id, {
      state: "active",
      updatedAt: Date.now(),
    })
  })
}
