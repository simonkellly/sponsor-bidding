import type { SponsorshipEmailType } from "../email"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, type MutationCtx } from "./_generated/server"
import { emailContext, emailType } from "./validators"
import { v } from "convex/values"

const subjectByType: Record<SponsorshipEmailType, string> = {
  invite: "Sponsorship auction invitation",
  auction_scheduled: "Sponsorship auction scheduled",
  auction_started: "Sponsorship auction now open",
  auction_active_reminder: "Sponsorship auction reminder",
  auction_ebay_outbid: "You have been outbid",
  auction_closed_winner: "You won the sponsorship auction",
  auction_closed_outbid: "Sponsorship auction result",
  auction_closed_none: "Sponsorship auction closed",
  internal_invoice: "Sponsorship auction invoice",
}

async function sponsorCc(ctx: MutationCtx, sponsorId: Id<"sponsors">) {
  const contacts = await ctx.db
    .query("sponsorContacts")
    .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsorId))
    .take(1_000)
  return contacts
    .filter((contact) => contact.active && contact.receivesCc)
    .map((contact) => contact.email)
}

export async function enqueueAuctionEmail(
  ctx: MutationCtx,
  input: {
    auction: Doc<"auctions">
    sponsorId: Id<"sponsors">
    emailType: SponsorshipEmailType
    dedupSuffix?: string
    sponsorHasBid?: boolean
  }
) {
  const sponsor = await ctx.db.get("sponsors", input.sponsorId)
  if (sponsor === null || !sponsor.active) return
  const dedupKey = [
    input.emailType,
    String(input.auction._id),
    String(input.sponsorId),
    input.dedupSuffix,
  ]
    .filter((part) => part !== undefined)
    .join(":")
  const existing = await ctx.db
    .query("emailDispatches")
    .withIndex("by_dedup_key", (q) => q.eq("dedupKey", dedupKey))
    .unique()
  if (existing !== null) return
  await ctx.db.insert("emailDispatches", {
    dedupKey,
    emailType: input.emailType,
    audience: "sponsor",
    recipientEmail: sponsor.email,
    recipientName: sponsor.name,
    cc: await sponsorCc(ctx, sponsor._id),
    subject: subjectByType[input.emailType],
    message: subjectByType[input.emailType],
    context: {
      competitionName: input.auction.competitionSnapshot.summary.name,
      settlementAmountCents: input.auction.settlementAmountCents,
      startsAt: input.auction.startsAt,
      endsAt: input.auction.endsAt,
      framework: input.auction.framework,
      startPriceCents: input.auction.startPriceCents,
      currency: input.auction.currency,
      sponsorHasBid: input.sponsorHasBid,
      antiSnipingEnabled:
        input.auction.antiSnipingWindowMs > 0 &&
        input.auction.antiSnipingExtendMs > 0,
    },
    auctionId: input.auction._id,
    sponsorId: sponsor._id,
    status: "pending",
    attempts: 0,
    createdAt: Date.now(),
  })
}

export async function enqueueAccessEmail(
  ctx: MutationCtx,
  input: { sponsor: Doc<"sponsors">; contact: Doc<"sponsorContacts"> }
) {
  const dedupKey = [
    "invite",
    String(input.sponsor._id),
    String(Date.now()),
  ].join(":")
  await ctx.db.insert("emailDispatches", {
    dedupKey,
    emailType: "invite",
    audience: "sponsor",
    recipientEmail: input.contact.email,
    recipientName: input.contact.name,
    subject: subjectByType.invite,
    message: subjectByType.invite,
    context: {},
    sponsorId: input.sponsor._id,
    status: "pending",
    attempts: 0,
    createdAt: Date.now(),
  })
}

export async function enqueueAuctionInviteEmails(
  ctx: MutationCtx,
  auction: Doc<"auctions">,
  emailType: "auction_scheduled" | "auction_started"
) {
  const invites = await ctx.db
    .query("auctionInvites")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auction._id))
    .take(1_000)
  for (const invite of invites) {
    await enqueueAuctionEmail(ctx, {
      auction,
      sponsorId: invite.sponsorId,
      emailType,
    })
  }
}

export async function enqueueAuctionOutcomeEmails(
  ctx: MutationCtx,
  auction: Doc<"auctions">
) {
  const invites = await ctx.db
    .query("auctionInvites")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auction._id))
    .take(1_000)
  for (const invite of invites) {
    const type =
      auction.winnerSponsorId === undefined
        ? "auction_closed_none"
        : auction.winnerSponsorId === invite.sponsorId
          ? "auction_closed_winner"
          : "auction_closed_outbid"
    await enqueueAuctionEmail(ctx, {
      auction,
      sponsorId: invite.sponsorId,
      emailType: type,
    })
  }
  const winner =
    auction.winnerSponsorId === undefined
      ? null
      : await ctx.db.get("sponsors", auction.winnerSponsorId)
  const dedupKey = `internal_invoice:${String(auction._id)}`
  const existing = await ctx.db
    .query("emailDispatches")
    .withIndex("by_dedup_key", (q) => q.eq("dedupKey", dedupKey))
    .unique()
  if (existing === null) {
    await ctx.db.insert("emailDispatches", {
      dedupKey,
      emailType: "internal_invoice",
      audience: "finance",
      subject: subjectByType.internal_invoice,
      message: subjectByType.internal_invoice,
      context: {
        competitionName: auction.competitionSnapshot.summary.name,
        settlementAmountCents: auction.settlementAmountCents,
        winnerSponsorName: winner?.name,
        currency: auction.currency,
      },
      auctionId: auction._id,
      status: "pending",
      attempts: 0,
      createdAt: Date.now(),
    })
  }
}

const claimedDispatch = v.object({
  id: v.string(),
  auctionId: v.optional(v.string()),
  emailType,
  audience: v.union(v.literal("sponsor"), v.literal("finance")),
  recipientEmail: v.optional(v.string()),
  recipientName: v.optional(v.string()),
  cc: v.optional(v.array(v.string())),
  subject: v.string(),
  message: v.string(),
  context: v.optional(emailContext),
  attempts: v.number(),
  processingToken: v.string(),
})

export const claim = mutation({
  args: { now: v.number(), limit: v.number() },
  returns: v.array(claimedDispatch),
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(50, Math.floor(args.limit)))
    const [pending, failed, abandoned] = await Promise.all([
      ctx.db
        .query("emailDispatches")
        .withIndex("by_status_and_created_at", (q) => q.eq("status", "pending"))
        .take(limit),
      ctx.db
        .query("emailDispatches")
        .withIndex("by_status_and_next_attempt_at", (q) =>
          q
            .eq("status", "failed")
            .gt("nextAttemptAt", 0)
            .lte("nextAttemptAt", args.now)
        )
        .take(limit),
      ctx.db
        .query("emailDispatches")
        .withIndex("by_status_and_processing_started_at", (q) =>
          q
            .eq("status", "processing")
            .lte("processingStartedAt", args.now - 10 * 60_000)
        )
        .take(limit),
    ])
    const candidates = [...pending, ...failed, ...abandoned].slice(0, limit)
    for (const dispatch of candidates) {
      const processingToken = `${String(dispatch._id)}:${String(dispatch.attempts + 1)}:${String(args.now)}`
      await ctx.db.patch("emailDispatches", dispatch._id, {
        status: "processing",
        attempts: dispatch.attempts + 1,
        lastAttemptAt: args.now,
        processingStartedAt: args.now,
        processingToken,
      })
    }
    return candidates.map((dispatch) => ({
      id: String(dispatch._id),
      auctionId:
        dispatch.auctionId === undefined
          ? undefined
          : String(dispatch.auctionId),
      emailType: dispatch.emailType,
      audience: dispatch.audience,
      recipientEmail: dispatch.recipientEmail,
      recipientName: dispatch.recipientName,
      cc: dispatch.cc,
      subject: dispatch.subject,
      message: dispatch.message,
      context: dispatch.context,
      attempts: dispatch.attempts + 1,
      processingToken: `${String(dispatch._id)}:${String(dispatch.attempts + 1)}:${String(args.now)}`,
    }))
  },
})

export const complete = mutation({
  args: {
    dispatchId: v.string(),
    processingToken: v.string(),
    emailId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("emailDispatches", args.dispatchId)
    if (id === null) return null
    const dispatch = await ctx.db.get("emailDispatches", id)
    if (
      dispatch?.status !== "processing" ||
      dispatch.processingToken !== args.processingToken
    ) {
      return null
    }
    await ctx.db.patch("emailDispatches", id, {
      status: "sent",
      emailId: args.emailId,
      sentAt: Date.now(),
      processingStartedAt: undefined,
      processingToken: undefined,
      nextAttemptAt: undefined,
      lastError: undefined,
    })
    return null
  },
})

export const fail = mutation({
  args: {
    dispatchId: v.string(),
    processingToken: v.string(),
    message: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("emailDispatches", args.dispatchId)
    if (id === null) return null
    const dispatch = await ctx.db.get("emailDispatches", id)
    if (
      dispatch?.status !== "processing" ||
      dispatch.processingToken !== args.processingToken
    ) {
      return null
    }
    const terminal = dispatch.attempts >= 8
    await ctx.db.patch("emailDispatches", id, {
      status: "failed",
      lastError: args.message.slice(0, 1_000),
      failedAt: terminal ? Date.now() : undefined,
      nextAttemptAt: terminal
        ? undefined
        : Date.now() + Math.min(60 * 60_000, 2 ** dispatch.attempts * 30_000),
      processingStartedAt: undefined,
      processingToken: undefined,
    })
    return null
  },
})
