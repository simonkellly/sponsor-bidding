import { v } from "convex/values"

export const auctionFramework = v.union(
  v.literal("first_sealed"),
  v.literal("vickrey"),
  v.literal("ebay_proxy")
)

export const auctionState = v.union(
  v.literal("draft"),
  v.literal("scheduled"),
  v.literal("active"),
  v.literal("closed")
)

export const competitionSummarySource = v.union(
  v.literal("host"),
  v.literal("wca"),
  v.literal("manual")
)

export const competitionSummary = v.object({
  name: v.string(),
  address: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  competitorLimit: v.optional(v.number()),
  eventIds: v.array(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
})

export const competitionSnapshot = v.object({
  summary: competitionSummary,
  source: competitionSummarySource,
  fetchedAt: v.number(),
})

export const incrementBracket = v.object({
  minCents: v.number(),
  maxCents: v.union(v.number(), v.null()),
  incrementCents: v.number(),
})

// Canonical auction argument field records. This leaf module is the single
// source for both the host-facing admin contract (`api/admin-args`) and the
// component mutations, so the runtime validators cannot drift across layers.
// Component mutations spread these and add only component-only fields (e.g.
// `actorKey`, and the host-resolved `competitionSnapshot` on update).
export const createAuctionFields = {
  competitionKey: v.string(),
  framework: auctionFramework,
  currency: v.string(),
  proxyIncrementBrackets: v.array(incrementBracket),
  startsAt: v.number(),
  endsAt: v.number(),
  antiSnipingWindowMs: v.number(),
  antiSnipingExtendMs: v.number(),
  startPriceCents: v.number(),
  competitionSnapshot,
  invitedSponsorIds: v.array(v.string()),
}

export const updateAuctionFields = {
  auctionId: v.string(),
  framework: v.optional(auctionFramework),
  currency: v.optional(v.string()),
  proxyIncrementBrackets: v.optional(v.array(incrementBracket)),
  startsAt: v.optional(v.number()),
  endsAt: v.optional(v.number()),
  antiSnipingWindowMs: v.optional(v.number()),
  antiSnipingExtendMs: v.optional(v.number()),
  startPriceCents: v.optional(v.number()),
  invitedSponsorIds: v.optional(v.array(v.string())),
}

export const emailType = v.union(
  v.literal("invite"),
  v.literal("auction_scheduled"),
  v.literal("auction_started"),
  v.literal("auction_active_reminder"),
  v.literal("auction_ebay_outbid"),
  v.literal("auction_closed_winner"),
  v.literal("auction_closed_outbid"),
  v.literal("auction_closed_none"),
  v.literal("internal_invoice")
)

export const emailContext = v.object({
  competitionName: v.optional(v.string()),
  portalUrl: v.optional(v.string()),
  adminUrl: v.optional(v.string()),
  settlementAmountCents: v.optional(v.number()),
  winnerSponsorName: v.optional(v.string()),
  startsAt: v.optional(v.number()),
  endsAt: v.optional(v.number()),
  frameworkDescription: v.optional(v.string()),
  framework: v.optional(auctionFramework),
  frameworkGuideUrl: v.optional(v.string()),
  startPriceCents: v.optional(v.number()),
  currency: v.optional(v.string()),
  sponsorHasBid: v.optional(v.boolean()),
  antiSnipingEnabled: v.optional(v.boolean()),
})

export const sponsorPropertyStatus = v.union(
  v.literal("not_offered"),
  v.literal("bidding"),
  v.literal("none"),
  v.literal("sponsor")
)

// --- Admin contract views ---------------------------------------------------
// Single source of truth for the admin API response shapes. The component
// returns these, host wrappers re-declare them as their `returns:` validators,
// and `api/admin.ts` derives its TypeScript types from them via `Infer`.

export const sponsorAdminView = v.object({
  id: v.string(),
  name: v.string(),
  email: v.string(),
  avatarUrl: v.optional(v.string()),
  authUserId: v.optional(v.string()),
  active: v.boolean(),
  lastAccessEmailSentAt: v.optional(v.number()),
  updatedAt: v.number(),
})

export const contactAdminView = v.object({
  id: v.string(),
  sponsorId: v.string(),
  name: v.string(),
  email: v.string(),
  authUserId: v.optional(v.string()),
  active: v.boolean(),
  isPrimary: v.boolean(),
  receivesCc: v.boolean(),
  portalAccess: v.boolean(),
  canBid: v.boolean(),
  lastAccessEmailSentAt: v.optional(v.number()),
})

export const auctionAdminView = v.object({
  id: v.string(),
  competitionKey: v.string(),
  competitionName: v.string(),
  framework: auctionFramework,
  state: auctionState,
  currency: v.string(),
  proxyIncrementBrackets: v.array(incrementBracket),
  startsAt: v.number(),
  endsAt: v.number(),
  antiSnipingWindowMs: v.number(),
  antiSnipingExtendMs: v.number(),
  startPriceCents: v.number(),
  currentPriceCents: v.optional(v.number()),
  currentLeaderSponsorId: v.optional(v.string()),
  settlementAmountCents: v.optional(v.number()),
  winnerSponsorId: v.optional(v.string()),
  invitedSponsorIds: v.array(v.string()),
  competitionSnapshot,
  updatedAt: v.number(),
})

export const sponsorOutcomeView = v.object({
  sponsorId: v.string(),
  isInvited: v.boolean(),
  isWinner: v.boolean(),
  totalBidCount: v.number(),
  validBidCount: v.number(),
  latestValidBidCents: v.optional(v.number()),
  latestValidBidAt: v.optional(v.number()),
  latestValidBidMode: v.optional(
    v.union(v.literal("manual"), v.literal("proxy"))
  ),
})

export const auctionDetailAdminView = v.object({
  auction: auctionAdminView,
  intentCount: v.number(),
  eventCount: v.number(),
  sponsorOutcomes: v.array(sponsorOutcomeView),
})

export const competitionSponsorshipStatusView = v.object({
  competitionKey: v.string(),
  status: sponsorPropertyStatus,
  sponsorId: v.optional(v.string()),
  sponsorName: v.optional(v.string()),
  settlementAmountCents: v.optional(v.number()),
  source: v.union(v.literal("auction"), v.literal("manual"), v.literal("none")),
})

export const auctionCloseResultView = v.object({
  winnerSponsorId: v.optional(v.string()),
  settlementAmountCents: v.optional(v.number()),
})
