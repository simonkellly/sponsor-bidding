import { v } from "convex/values"

export const competitionSummarySourceValidator = v.union(
  v.literal("host"),
  v.literal("wca"),
  v.literal("manual")
)

export const competitionSummaryValidator = v.object({
  name: v.string(),
  address: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  competitorLimit: v.optional(v.number()),
  eventIds: v.array(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
})

export const sponsorshipAdminCompetitionOptionValidator = v.object({
  id: v.string(),
  key: v.string(),
  source: competitionSummarySourceValidator,
  summary: competitionSummaryValidator,
})

export const auctionFrameworkValidator = v.union(
  v.literal("first_sealed"),
  v.literal("vickrey"),
  v.literal("ebay_proxy")
)

export const auctionStateValidator = v.union(
  v.literal("draft"),
  v.literal("scheduled"),
  v.literal("active"),
  v.literal("closed")
)

export const sponsorBidStatusValidator = v.union(
  v.literal("winning"),
  v.literal("not_winning"),
  v.literal("winner"),
  v.literal("not_winner"),
  v.literal("bid_submitted"),
  v.literal("no_bid_submitted")
)

export const sponsorAuctionListItemValidator = v.object({
  id: v.string(),
  competitionKey: v.string(),
  competitionName: v.string(),
  framework: auctionFrameworkValidator,
  state: auctionStateValidator,
  currency: v.string(),
  competitionSummary: competitionSummaryValidator,
  competitionSummarySource: competitionSummarySourceValidator,
  startsAt: v.number(),
  endsAt: v.number(),
  startPriceCents: v.number(),
  currentPriceCents: v.optional(v.number()),
  minimumNextBidCents: v.number(),
  settlementAmountCents: v.optional(v.number()),
  sponsorBidStatus: v.optional(sponsorBidStatusValidator),
})

export const sponsorBidEventValidator = v.object({
  id: v.string(),
  sponsorLabel: v.string(),
  isOwnBid: v.boolean(),
  amountCents: v.number(),
  isAuto: v.boolean(),
  createdAt: v.number(),
})

export const sponsorAuctionDetailValidator = v.object({
  auction: sponsorAuctionListItemValidator,
  events: v.array(sponsorBidEventValidator),
  bidHistoryVisible: v.boolean(),
  sponsorPropertyStatus: v.union(
    v.literal("not_offered"),
    v.literal("bidding"),
    v.literal("none"),
    v.literal("sponsor")
  ),
  myLastBidCents: v.optional(v.number()),
  myMaxBidCents: v.optional(v.number()),
  canBid: v.boolean(),
})

export const sponsorProfileValidator = v.object({
  sponsor: v.object({
    id: v.string(),
    name: v.string(),
    email: v.string(),
    avatarUrl: v.optional(v.string()),
    active: v.boolean(),
    lastAccessEmailSentAt: v.optional(v.number()),
  }),
  contact: v.optional(
    v.object({
      id: v.string(),
      sponsorId: v.string(),
      name: v.string(),
      email: v.string(),
      active: v.boolean(),
      isPrimary: v.boolean(),
      receivesCc: v.boolean(),
      portalAccess: v.boolean(),
      canBid: v.boolean(),
      lastAccessEmailSentAt: v.optional(v.number()),
    })
  ),
  permissions: v.object({
    canBid: v.boolean(),
    portalAccess: v.boolean(),
    receivesCc: v.boolean(),
  }),
})

export const sponsorSponsorshipListItemValidator = v.object({
  competitionKey: v.string(),
  competitionName: v.string(),
  competitionSummary: competitionSummaryValidator,
  competitionSummarySource: competitionSummarySourceValidator,
  lifecycle: v.union(
    v.literal("upcoming"),
    v.literal("ongoing"),
    v.literal("completed")
  ),
  managementAuctionId: v.optional(v.string()),
  acquiredVia: v.union(
    v.literal("auction_win"),
    v.literal("manual_assignment")
  ),
})

export const sponsorBidMutationResultValidator = v.object({
  currentPriceCents: v.number(),
  extendedEndsAt: v.optional(v.number()),
})
