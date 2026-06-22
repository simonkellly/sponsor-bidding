import { v } from "convex/values"
import { validateIncrementBrackets } from "../../config"
import { resolveAuctionStartTargetState } from "../../domain/auction-lifecycle"
import { compareBidIntentChronologyWithIdTieBreak } from "../../domain/auction-state"
import { internal } from "../_generated/api"
import type { Doc, Id } from "../_generated/dataModel"
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server"
import { closeActiveAuction } from "../auctionPersistence"
import { enqueueAuctionInviteEmails } from "../emailOutbox"
import {
  auctionAdminView,
  auctionCloseResultView,
  auctionDetailAdminView,
  competitionSnapshot,
  createAuctionFields,
  updateAuctionFields,
} from "../validators"
import { sanitizeText } from "../../domain/text"
import { badRequest, notFound } from "./shared"

async function mapAuctionAdminView(
  ctx: QueryCtx | MutationCtx,
  auction: Doc<"auctions">
) {
  const invites = await ctx.db
    .query("auctionInvites")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auction._id))
    .take(1_000)
  return {
    id: String(auction._id),
    competitionKey: auction.competitionKey,
    competitionName: auction.competitionSnapshot.summary.name,
    framework: auction.framework,
    state: auction.state,
    currency: auction.currency,
    proxyIncrementBrackets: auction.proxyIncrementBrackets,
    startsAt: auction.startsAt,
    endsAt: auction.endsAt,
    antiSnipingWindowMs: auction.antiSnipingWindowMs,
    antiSnipingExtendMs: auction.antiSnipingExtendMs,
    startPriceCents: auction.startPriceCents,
    currentPriceCents: auction.currentPriceCents,
    currentLeaderSponsorId:
      auction.currentLeaderSponsorId === undefined
        ? undefined
        : String(auction.currentLeaderSponsorId),
    settlementAmountCents: auction.settlementAmountCents,
    winnerSponsorId:
      auction.winnerSponsorId === undefined
        ? undefined
        : String(auction.winnerSponsorId),
    invitedSponsorIds: invites.map((invite) => String(invite.sponsorId)),
    competitionSnapshot: auction.competitionSnapshot,
    updatedAt: auction.updatedAt,
  }
}

async function resolveInvitedSponsorIds(
  ctx: MutationCtx,
  invitedSponsorIds: string[]
) {
  const sponsorIds = invitedSponsorIds.map((value) => {
    const id = ctx.db.normalizeId("sponsors", value)
    if (id === null) notFound("Invited sponsor not found.")
    return id
  })
  await Promise.all(
    sponsorIds.map(async (sponsorId) => {
      const sponsor = await ctx.db.get("sponsors", sponsorId)
      if (sponsor === null || !sponsor.active) {
        notFound("Invited sponsor not found or inactive.")
      }
    })
  )
  return sponsorIds
}

async function replaceAuctionInvites(
  ctx: MutationCtx,
  auctionId: Id<"auctions">,
  sponsorIds: Id<"sponsors">[],
  actorKey: string
) {
  const existing = await ctx.db
    .query("auctionInvites")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
    .take(1_000)
  await Promise.all(
    existing.map((invite) => ctx.db.delete("auctionInvites", invite._id))
  )
  const now = Date.now()
  await Promise.all(
    [...new Set(sponsorIds)].map((sponsorId) =>
      ctx.db.insert("auctionInvites", {
        auctionId,
        sponsorId,
        invitedByKey: actorKey,
        invitedAt: now,
      })
    )
  )
}

export const listAuctions = query({
  args: {},
  returns: v.array(auctionAdminView),
  handler: async (ctx) => {
    const auctions = await ctx.db.query("auctions").take(1_000)
    return await Promise.all(
      auctions.map((auction) => mapAuctionAdminView(ctx, auction))
    )
  },
})

export const createAuction = mutation({
  args: {
    actorKey: v.string(),
    ...createAuctionFields,
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const competitionKey = sanitizeText(args.competitionKey)
    if (competitionKey.length === 0) badRequest("Competition is required.")
    if (!Number.isFinite(args.startsAt) || !Number.isFinite(args.endsAt)) {
      badRequest("Auction start and end must be valid dates.")
    }
    if (args.endsAt <= args.startsAt)
      badRequest("Auction end must be after its start.")
    if (!Number.isFinite(args.startPriceCents)) {
      badRequest("Opening price must be a valid amount.")
    }
    if (args.startPriceCents < 100) {
      badRequest("Opening price must be at least 1.00 in the auction currency.")
    }
    if (
      !Number.isFinite(args.antiSnipingWindowMs) ||
      !Number.isFinite(args.antiSnipingExtendMs) ||
      args.antiSnipingWindowMs <= 0 ||
      args.antiSnipingExtendMs <= 0
    ) {
      badRequest("Anti-sniping settings must be positive durations.")
    }
    if (args.invitedSponsorIds.length === 0) {
      badRequest("Invite at least one sponsor.")
    }
    const existingAuctions = await ctx.db
      .query("auctions")
      .withIndex("by_competition_key", (q) =>
        q.eq("competitionKey", competitionKey)
      )
      .take(1_000)
    if (existingAuctions.some((auction) => auction.state !== "closed")) {
      badRequest("This competition already has an open auction.")
    }
    try {
      validateIncrementBrackets(args.proxyIncrementBrackets)
    } catch (error) {
      badRequest(
        error instanceof Error ? error.message : "Bid increments are invalid."
      )
    }
    const currency = sanitizeText(args.currency).toUpperCase()
    if (currency.length === 0) badRequest("Currency is required.")
    const sponsorIds = await resolveInvitedSponsorIds(
      ctx,
      args.invitedSponsorIds
    )
    const now = Date.now()
    const auctionId = await ctx.db.insert("auctions", {
      competitionKey,
      framework: args.framework,
      state: "draft",
      currency,
      proxyIncrementBrackets: args.proxyIncrementBrackets,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      antiSnipingWindowMs: Math.max(0, args.antiSnipingWindowMs),
      antiSnipingExtendMs: Math.max(0, args.antiSnipingExtendMs),
      startPriceCents: Math.floor(args.startPriceCents),
      competitionSnapshot: args.competitionSnapshot,
      createdByKey: args.actorKey,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    await Promise.all(
      [...new Set(sponsorIds)].map((sponsorId) =>
        ctx.db.insert("auctionInvites", {
          auctionId,
          sponsorId,
          invitedByKey: args.actorKey,
          invitedAt: now,
        })
      )
    )
    return String(auctionId)
  },
})

export const publishAuction = mutation({
  args: { actorKey: v.string(), auctionId: v.string() },
  returns: v.union(v.literal("scheduled"), v.literal("active")),
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) notFound("Auction not found.")
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) notFound("Auction not found.")
    if (auction.state !== "draft" && auction.state !== "scheduled") {
      badRequest("Only draft or scheduled auctions can be published.")
    }
    if (auction.endsAt <= Date.now()) {
      badRequest("Auction end must be in the future.")
    }
    const invite = await ctx.db
      .query("auctionInvites")
      .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
      .first()
    if (invite === null) {
      badRequest("Invite at least one sponsor before publishing.")
    }
    const target = resolveAuctionStartTargetState({
      state: auction.state,
      startsAt: auction.startsAt,
      now: Date.now(),
    })
    if (target === "noop") return "scheduled"
    const state = target
    const scheduledFunctionId = await ctx.scheduler.runAt(
      state === "scheduled"
        ? auction.startsAt
        : Math.max(auction.endsAt, Date.now()),
      state === "scheduled"
        ? internal.lifecycle.activate
        : internal.lifecycle.close,
      { auctionId }
    )
    await ctx.db.patch("auctions", auctionId, {
      state,
      ...(state === "scheduled"
        ? { activationScheduledFunctionId: scheduledFunctionId }
        : { closureScheduledFunctionId: scheduledFunctionId }),
      updatedByKey: args.actorKey,
      updatedAt: Date.now(),
    })
    const published = await ctx.db.get("auctions", auctionId)
    if (published !== null) {
      await enqueueAuctionInviteEmails(
        ctx,
        published,
        state === "scheduled" ? "auction_scheduled" : "auction_started"
      )
      if (state === "active") {
        await ctx.scheduler.runAfter(0, internal.lifecycle.scheduleReminders, {
          auctionId,
        })
      }
    }
    return state
  },
})

export const closeAuction = mutation({
  args: { actorKey: v.string(), auctionId: v.string() },
  returns: auctionCloseResultView,
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) notFound("Auction not found.")
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) notFound("Auction not found.")
    if (auction.state !== "active")
      badRequest("Only an active auction can be closed.")
    if (auction.closureScheduledFunctionId !== undefined) {
      await ctx.scheduler.cancel(auction.closureScheduledFunctionId)
    }
    return await closeActiveAuction(ctx, auctionId, args.actorKey)
  },
})

export const updateAuction = mutation({
  args: {
    actorKey: v.string(),
    // Host-resolved snapshot is component-only; the rest is the shared contract.
    competitionSnapshot: v.optional(competitionSnapshot),
    ...updateAuctionFields,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) notFound("Auction not found.")
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) notFound("Auction not found.")
    if (auction.state === "closed") {
      badRequest("Closed auctions cannot be edited.")
    }
    const editsAuction =
      args.framework !== undefined ||
      args.currency !== undefined ||
      args.proxyIncrementBrackets !== undefined ||
      args.startsAt !== undefined ||
      args.endsAt !== undefined ||
      args.antiSnipingWindowMs !== undefined ||
      args.antiSnipingExtendMs !== undefined ||
      args.startPriceCents !== undefined ||
      args.competitionSnapshot !== undefined ||
      args.invitedSponsorIds !== undefined
    if (auction.state === "active" && editsAuction) {
      badRequest(
        "Active auctions cannot be edited. Close and relaunch if changes are required."
      )
    }
    const nextStartsAt = args.startsAt ?? auction.startsAt
    const nextEndsAt = args.endsAt ?? auction.endsAt
    if (!Number.isFinite(nextStartsAt) || !Number.isFinite(nextEndsAt)) {
      badRequest("Auction start and end must be valid dates.")
    }
    if (nextEndsAt <= nextStartsAt) {
      badRequest("Auction end must be after its start.")
    }
    if (
      args.startPriceCents !== undefined &&
      (!Number.isFinite(args.startPriceCents) || args.startPriceCents < 100)
    ) {
      badRequest("Opening price must be at least 1.00 in the auction currency.")
    }
    if (
      (args.antiSnipingWindowMs !== undefined &&
        (!Number.isFinite(args.antiSnipingWindowMs) ||
          args.antiSnipingWindowMs <= 0)) ||
      (args.antiSnipingExtendMs !== undefined &&
        (!Number.isFinite(args.antiSnipingExtendMs) ||
          args.antiSnipingExtendMs <= 0))
    ) {
      badRequest("Anti-sniping settings must be positive durations.")
    }
    if (args.invitedSponsorIds?.length === 0) {
      badRequest("Invite at least one sponsor.")
    }
    if (args.proxyIncrementBrackets !== undefined) {
      try {
        validateIncrementBrackets(args.proxyIncrementBrackets)
      } catch (error) {
        badRequest(
          error instanceof Error ? error.message : "Bid increments are invalid."
        )
      }
    }
    const patch: Partial<Doc<"auctions">> = {
      updatedByKey: args.actorKey,
      updatedAt: Date.now(),
    }
    if (args.framework !== undefined) patch.framework = args.framework
    if (args.currency !== undefined) {
      const currency = sanitizeText(args.currency).toUpperCase()
      if (currency.length === 0) badRequest("Currency is required.")
      patch.currency = currency
    }
    if (args.proxyIncrementBrackets !== undefined) {
      patch.proxyIncrementBrackets = args.proxyIncrementBrackets
    }
    if (args.startsAt !== undefined) patch.startsAt = args.startsAt
    if (args.endsAt !== undefined) patch.endsAt = args.endsAt
    if (args.antiSnipingWindowMs !== undefined) {
      patch.antiSnipingWindowMs = Math.max(0, args.antiSnipingWindowMs)
    }
    if (args.antiSnipingExtendMs !== undefined) {
      patch.antiSnipingExtendMs = Math.max(0, args.antiSnipingExtendMs)
    }
    if (args.startPriceCents !== undefined) {
      patch.startPriceCents = Math.floor(args.startPriceCents)
    }
    if (args.competitionSnapshot !== undefined) {
      patch.competitionSnapshot = args.competitionSnapshot
    }
    await ctx.db.patch("auctions", auctionId, patch)
    if (args.invitedSponsorIds !== undefined) {
      const sponsorIds = await resolveInvitedSponsorIds(
        ctx,
        args.invitedSponsorIds
      )
      await replaceAuctionInvites(ctx, auctionId, sponsorIds, args.actorKey)
    }
    if (auction.state === "scheduled" && args.startsAt !== undefined) {
      if (auction.activationScheduledFunctionId !== undefined) {
        await ctx.scheduler.cancel(auction.activationScheduledFunctionId)
      }
      const activationScheduledFunctionId = await ctx.scheduler.runAt(
        nextStartsAt,
        internal.lifecycle.activate,
        { auctionId }
      )
      await ctx.db.patch("auctions", auctionId, {
        activationScheduledFunctionId,
      })
    }
    return null
  },
})

export const setAuctionSnapshot = mutation({
  args: {
    auctionId: v.string(),
    snapshot: competitionSnapshot,
    onlyIfNotWca: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) return null
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) return null
    if (
      args.onlyIfNotWca === true &&
      auction.competitionSnapshot.source === "wca"
    ) {
      return null
    }
    await ctx.db.patch("auctions", auctionId, {
      competitionSnapshot: args.snapshot,
    })
    return null
  },
})

export const getAuction = query({
  args: { auctionId: v.string() },
  returns: v.union(auctionDetailAdminView, v.null()),
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) return null
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) return null
    const [invites, intents, events] = await Promise.all([
      ctx.db
        .query("auctionInvites")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
      ctx.db
        .query("bidIntents")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
      ctx.db
        .query("bidEvents")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
    ])
    const invitedSponsorIds = invites.map((invite) => invite.sponsorId)
    const invitedSet = new Set<Id<"sponsors">>(invitedSponsorIds)
    const totalBidCount = new Map<Id<"sponsors">, number>()
    const validBidCount = new Map<Id<"sponsors">, number>()
    const latestValidIntent = new Map<Id<"sponsors">, Doc<"bidIntents">>()
    const outcomeSponsorIds = new Set<Id<"sponsors">>(invitedSponsorIds)
    for (const intent of intents) {
      outcomeSponsorIds.add(intent.sponsorId)
      totalBidCount.set(
        intent.sponsorId,
        (totalBidCount.get(intent.sponsorId) ?? 0) + 1
      )
      if (!intent.isValid) continue
      validBidCount.set(
        intent.sponsorId,
        (validBidCount.get(intent.sponsorId) ?? 0) + 1
      )
      const latest = latestValidIntent.get(intent.sponsorId)
      if (
        latest === undefined ||
        compareBidIntentChronologyWithIdTieBreak(intent, latest) > 0
      ) {
        latestValidIntent.set(intent.sponsorId, intent)
      }
    }
    const sponsorOutcomes = [...outcomeSponsorIds]
      .map((sponsorId) => {
        const latest = latestValidIntent.get(sponsorId)
        return {
          sponsorId: String(sponsorId),
          isInvited: invitedSet.has(sponsorId),
          isWinner: auction.winnerSponsorId === sponsorId,
          totalBidCount: totalBidCount.get(sponsorId) ?? 0,
          validBidCount: validBidCount.get(sponsorId) ?? 0,
          latestValidBidCents: latest?.amountCents,
          latestValidBidAt: latest?.createdAt,
          latestValidBidMode: latest?.mode,
        }
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1
        const aBid = a.latestValidBidCents ?? -1
        const bBid = b.latestValidBidCents ?? -1
        if (aBid !== bBid) return bBid - aBid
        if (a.validBidCount !== b.validBidCount) {
          return b.validBidCount - a.validBidCount
        }
        if (a.totalBidCount !== b.totalBidCount) {
          return b.totalBidCount - a.totalBidCount
        }
        return a.sponsorId.localeCompare(b.sponsorId)
      })
    return {
      auction: await mapAuctionAdminView(ctx, auction),
      intentCount: intents.length,
      eventCount: events.length,
      sponsorOutcomes,
    }
  },
})

export const removeAuction = mutation({
  args: { actorKey: v.string(), auctionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auctionId = ctx.db.normalizeId("auctions", args.auctionId)
    if (auctionId === null) return null
    const auction = await ctx.db.get("auctions", auctionId)
    if (auction === null) return null
    if (auction.state === "active" || auction.state === "closed") {
      badRequest("Only draft or scheduled auctions can be deleted.")
    }
    if (auction.activationScheduledFunctionId !== undefined) {
      await ctx.scheduler.cancel(auction.activationScheduledFunctionId)
    }
    if (auction.closureScheduledFunctionId !== undefined) {
      await ctx.scheduler.cancel(auction.closureScheduledFunctionId)
    }
    const [
      invites,
      intents,
      sponsorBids,
      events,
      reminders,
      outbidNotices,
      dispatches,
    ] = await Promise.all([
      ctx.db
        .query("auctionInvites")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
      ctx.db
        .query("bidIntents")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(10_000),
      ctx.db
        .query("auctionSponsorBids")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(10_000),
      ctx.db
        .query("bidEvents")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
      ctx.db
        .query("auctionReminders")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
      ctx.db
        .query("auctionOutbidNotices")
        .withIndex("by_auction_id_and_sponsor_id", (q) =>
          q.eq("auctionId", auctionId)
        )
        .take(1_000),
      ctx.db
        .query("emailDispatches")
        .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
        .take(1_000),
    ])
    await Promise.all(
      reminders.flatMap((reminder) =>
        reminder.scheduledFunctionId === undefined
          ? []
          : [ctx.scheduler.cancel(reminder.scheduledFunctionId)]
      )
    )
    await Promise.all([
      ...invites.map((row) => ctx.db.delete("auctionInvites", row._id)),
      ...intents.map((row) => ctx.db.delete("bidIntents", row._id)),
      ...sponsorBids.map((row) => ctx.db.delete("auctionSponsorBids", row._id)),
      ...events.map((row) => ctx.db.delete("bidEvents", row._id)),
      ...reminders.map((row) => ctx.db.delete("auctionReminders", row._id)),
      ...outbidNotices.map((row) =>
        ctx.db.delete("auctionOutbidNotices", row._id)
      ),
      ...dispatches.map((row) => ctx.db.delete("emailDispatches", row._id)),
    ])
    await ctx.db.delete("auctions", auctionId)
    return null
  },
})
