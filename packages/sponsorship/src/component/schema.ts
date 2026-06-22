import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import {
  auctionFramework,
  auctionState,
  competitionSnapshot,
  emailContext,
  emailType,
  incrementBracket,
  sponsorPropertyStatus,
} from "./validators"

export default defineSchema({
  sponsors: defineTable({
    name: v.string(),
    email: v.string(),
    emailNormalized: v.string(),
    avatarUrl: v.optional(v.string()),
    authUserId: v.optional(v.string()),
    lastAccessEmailSentAt: v.optional(v.number()),
    active: v.boolean(),
    createdByKey: v.string(),
    updatedByKey: v.string(),
    updatedAt: v.number(),
  })
    .index("by_email_normalized", ["emailNormalized"])
    .index("by_auth_user_id", ["authUserId"])
    .index("by_name", ["name"]),

  sponsorContacts: defineTable({
    sponsorId: v.id("sponsors"),
    name: v.string(),
    email: v.string(),
    emailNormalized: v.string(),
    authUserId: v.optional(v.string()),
    active: v.boolean(),
    isPrimary: v.boolean(),
    receivesCc: v.boolean(),
    portalAccess: v.boolean(),
    canBid: v.boolean(),
    lastAccessEmailSentAt: v.optional(v.number()),
    createdByKey: v.string(),
    updatedByKey: v.string(),
    updatedAt: v.number(),
  })
    .index("by_sponsor_id", ["sponsorId"])
    .index("by_email_normalized", ["emailNormalized"])
    .index("by_auth_user_id", ["authUserId"]),

  auctions: defineTable({
    competitionKey: v.string(),
    framework: auctionFramework,
    state: auctionState,
    currency: v.string(),
    proxyIncrementBrackets: v.array(incrementBracket),
    startsAt: v.number(),
    endsAt: v.number(),
    activationScheduledFunctionId: v.optional(v.id("_scheduled_functions")),
    closureScheduledFunctionId: v.optional(v.id("_scheduled_functions")),
    antiSnipingWindowMs: v.number(),
    antiSnipingExtendMs: v.number(),
    startPriceCents: v.number(),
    currentPriceCents: v.optional(v.number()),
    currentLeaderSponsorId: v.optional(v.id("sponsors")),
    currentLeaderMaxCents: v.optional(v.number()),
    winnerSponsorId: v.optional(v.id("sponsors")),
    winningBidId: v.optional(v.id("bidIntents")),
    settlementAmountCents: v.optional(v.number()),
    competitionSnapshot,
    readinessSnapshotJson: v.optional(v.string()),
    createdByKey: v.string(),
    updatedByKey: v.string(),
    updatedAt: v.number(),
  })
    .index("by_current_leader_sponsor_id_and_state", [
      "currentLeaderSponsorId",
      "state",
    ])
    .index("by_competition_key", ["competitionKey"])
    .index("by_state_and_ends_at", ["state", "endsAt"])
    .index("by_state_and_starts_at", ["state", "startsAt"])
    .index("by_competition_key_and_state", ["competitionKey", "state"])
    .index("by_winner_sponsor_id_and_state_and_updated_at", [
      "winnerSponsorId",
      "state",
      "updatedAt",
    ]),

  auctionInvites: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.id("sponsors"),
    invitedByKey: v.string(),
    invitedAt: v.number(),
    inviteSentAt: v.optional(v.number()),
  })
    .index("by_auction_id", ["auctionId"])
    .index("by_sponsor_id", ["sponsorId"])
    .index("by_auction_id_and_sponsor_id", ["auctionId", "sponsorId"]),

  auctionReminders: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.id("sponsors"),
    scheduledFor: v.number(),
    sent: v.boolean(),
    sentAt: v.optional(v.number()),
    scheduledFunctionId: v.optional(v.id("_scheduled_functions")),
  })
    .index("by_sent_and_scheduled_for", ["sent", "scheduledFor"])
    .index("by_auction_id", ["auctionId"])
    .index("by_auction_id_and_sponsor_id", ["auctionId", "sponsorId"]),

  auctionOutbidNotices: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.id("sponsors"),
    sentAt: v.number(),
  }).index("by_auction_id_and_sponsor_id", ["auctionId", "sponsorId"]),

  emailDispatches: defineTable({
    dedupKey: v.string(),
    emailType,
    audience: v.union(v.literal("sponsor"), v.literal("finance")),
    recipientEmail: v.optional(v.string()),
    recipientName: v.optional(v.string()),
    cc: v.optional(v.array(v.string())),
    subject: v.string(),
    message: v.string(),
    context: v.optional(emailContext),
    auctionId: v.optional(v.id("auctions")),
    sponsorId: v.optional(v.id("sponsors")),
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("sent"),
      v.literal("skipped"),
      v.literal("failed")
    ),
    emailId: v.optional(v.string()),
    attempts: v.number(),
    createdAt: v.number(),
    nextAttemptAt: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    processingStartedAt: v.optional(v.number()),
    processingToken: v.optional(v.string()),
    lastError: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    failedAt: v.optional(v.number()),
  })
    .index("by_dedup_key", ["dedupKey"])
    .index("by_status_and_created_at", ["status", "createdAt"])
    .index("by_status_and_next_attempt_at", ["status", "nextAttemptAt"])
    .index("by_status_and_processing_started_at", [
      "status",
      "processingStartedAt",
    ])
    .index("by_auction_id", ["auctionId"]),

  bidIntents: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.id("sponsors"),
    mode: v.union(v.literal("manual"), v.literal("proxy")),
    amountCents: v.number(),
    maxAmountCents: v.optional(v.number()),
    isValid: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_auction_id", ["auctionId"])
    .index("by_auction_id_and_sponsor_id", ["auctionId", "sponsorId"])
    .index("by_auction_id_and_created_at", ["auctionId", "createdAt"])
    .index("by_sponsor_id_and_is_valid", ["sponsorId", "isValid"]),

  // Canonical per-(auction, sponsor) bid standing. Derived from the
  // append-only `bidIntents` history and maintained transactionally on each
  // bid so the money path resolves leader/price/settlement from a set bounded
  // by sponsor count rather than replaying (and truncating) bid history.
  auctionSponsorBids: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.id("sponsors"),
    latestIntentId: v.id("bidIntents"),
    latestAmountCents: v.number(),
    latestCreatedAt: v.number(),
    latestCreationOrder: v.number(),
    maxAmountCents: v.number(),
    firstMaxSetAt: v.number(),
    firstMaxSetOrder: v.number(),
    updatedAt: v.number(),
  })
    .index("by_auction_id", ["auctionId"])
    .index("by_auction_id_and_sponsor_id", ["auctionId", "sponsorId"])
    .index("by_sponsor_id", ["sponsorId"]),

  bidEvents: defineTable({
    auctionId: v.id("auctions"),
    sponsorId: v.optional(v.id("sponsors")),
    amountCents: v.number(),
    isAuto: v.boolean(),
    intentId: v.optional(v.id("bidIntents")),
    createdAt: v.number(),
  })
    .index("by_auction_id", ["auctionId"])
    .index("by_auction_id_and_created_at", ["auctionId", "createdAt"]),

  competitionSponsorOverrides: defineTable({
    competitionKey: v.string(),
    competitionSnapshot: v.optional(competitionSnapshot),
    manualSponsorPropertyStatus: v.optional(sponsorPropertyStatus),
    manualSponsorId: v.optional(v.id("sponsors")),
    updatedByKey: v.string(),
    updatedAt: v.number(),
  })
    .index("by_competition_key", ["competitionKey"])
    .index("by_manual_sponsor_id", ["manualSponsorId"]),
})
