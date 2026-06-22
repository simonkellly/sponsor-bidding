import {
  sponsorAuctionDetailValidator,
  sponsorAuctionListItemValidator,
  sponsorBidMutationResultValidator,
  sponsorProfileValidator,
  sponsorSponsorshipListItemValidator,
} from "../api/validators"
import {
  resolveAuctionBidStateFromSponsorStates,
  sponsorBidStatesToProxyContenders,
} from "../domain/auction-state"
import {
  deriveProxyBidEffect,
  minNextBidCents,
  resolveProxyState,
} from "../domain/bidding"
import { loadSponsorBidStates, recordSponsorBid } from "./bidState"
import { isProxyAuctionFramework } from "../domain/auction-framework"
import {
  compareSponsorshipCompetitionDates,
  resolveSponsorshipLifecycle,
} from "../domain/competition-lifecycle"
import { resolveSponsorBidStatus } from "../domain/sponsor-bid-status"
import {
  isBidHistoryVisibleToSponsor,
  isSponsorVisibleAuctionState,
} from "../domain/visibility"
import type { Doc, Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { enqueueAuctionEmail } from "./emailOutbox"
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { ConvexError, v } from "convex/values"

type ReadCtx = QueryCtx | MutationCtx

function fail(
  code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND",
  message: string
): never {
  throw new ConvexError({ code, message })
}

async function principalForAuthUser(ctx: ReadCtx, authUserId: string) {
  const contact = await ctx.db
    .query("sponsorContacts")
    .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
    .unique()
  if (contact !== null) {
    if (!contact.active || !contact.portalAccess) return null
    const contactSponsor = await ctx.db.get("sponsors", contact.sponsorId)
    if (contactSponsor === null || !contactSponsor.active) return null
    return {
      sponsor: contactSponsor,
      contact,
      permissions: {
        canBid: contact.canBid,
        portalAccess: contact.portalAccess,
        receivesCc: contact.receivesCc,
      },
    }
  }

  // Legacy sponsor records may predate primary contacts. Keep that fallback
  // behind the contact lookup so contact permissions remain authoritative.
  const sponsor = await ctx.db
    .query("sponsors")
    .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
    .unique()
  if (sponsor === null) return null
  if (!sponsor.active) fail("FORBIDDEN", "Sponsor access is disabled.")
  return {
    sponsor,
    contact: undefined,
    permissions: { canBid: true, portalAccess: true, receivesCc: false },
  }
}

function mapProfile(
  principal: NonNullable<Awaited<ReturnType<typeof principalForAuthUser>>>
) {
  return {
    sponsor: {
      id: String(principal.sponsor._id),
      name: principal.sponsor.name,
      email: principal.sponsor.email,
      avatarUrl: principal.sponsor.avatarUrl,
      active: principal.sponsor.active,
      lastAccessEmailSentAt: principal.sponsor.lastAccessEmailSentAt,
    },
    contact:
      principal.contact === undefined
        ? undefined
        : {
            id: String(principal.contact._id),
            sponsorId: String(principal.contact.sponsorId),
            name: principal.contact.name,
            email: principal.contact.email,
            active: principal.contact.active,
            isPrimary: principal.contact.isPrimary,
            receivesCc: principal.contact.receivesCc,
            portalAccess: principal.contact.portalAccess,
            canBid: principal.contact.canBid,
            lastAccessEmailSentAt: principal.contact.lastAccessEmailSentAt,
          },
    permissions: principal.permissions,
  }
}

export const profileForAuthUser = query({
  args: { authUserId: v.string() },
  returns: v.union(sponsorProfileValidator, v.null()),
  handler: async (ctx, args) => {
    const principal = await principalForAuthUser(ctx, args.authUserId)
    return principal === null ? null : mapProfile(principal)
  },
})

async function sponsorBidStateForSponsor(
  ctx: ReadCtx,
  auctionId: Id<"auctions">,
  sponsorId: Id<"sponsors">
) {
  // A sponsor holds a canonical standing iff they have at least one valid
  // intent, so this is the bounded equivalent of scanning their bid history.
  return await ctx.db
    .query("auctionSponsorBids")
    .withIndex("by_auction_id_and_sponsor_id", (q) =>
      q.eq("auctionId", auctionId).eq("sponsorId", sponsorId)
    )
    .unique()
}

async function sponsorHasBid(
  ctx: ReadCtx,
  auctionId: Id<"auctions">,
  sponsorId: Id<"sponsors">
) {
  return (await sponsorBidStateForSponsor(ctx, auctionId, sponsorId)) !== null
}

async function mapAuction(
  ctx: ReadCtx,
  auction: Doc<"auctions">,
  sponsorId: Id<"sponsors">
) {
  const hasSponsorValidBid = await sponsorHasBid(ctx, auction._id, sponsorId)
  return {
    id: String(auction._id),
    competitionKey: auction.competitionKey,
    competitionName: auction.competitionSnapshot.summary.name,
    framework: auction.framework,
    state: auction.state,
    currency: auction.currency,
    competitionSummary: auction.competitionSnapshot.summary,
    competitionSummarySource: auction.competitionSnapshot.source,
    startsAt: auction.startsAt,
    endsAt: auction.endsAt,
    startPriceCents: auction.startPriceCents,
    currentPriceCents: isProxyAuctionFramework(auction.framework)
      ? auction.currentPriceCents
      : undefined,
    minimumNextBidCents: isProxyAuctionFramework(auction.framework)
      ? minNextBidCents(
          auction.currentPriceCents ?? null,
          auction.startPriceCents,
          auction.proxyIncrementBrackets
        )
      : auction.startPriceCents,
    settlementAmountCents: auction.settlementAmountCents,
    sponsorBidStatus: resolveSponsorBidStatus({
      auction,
      sponsorId,
      hasSponsorValidBid,
    }),
  }
}

async function invitedAuctions(ctx: ReadCtx, sponsorId: Id<"sponsors">) {
  const invites = await ctx.db
    .query("auctionInvites")
    .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsorId))
    .take(1_000)
  const auctions = await Promise.all(
    invites.map((invite) => ctx.db.get("auctions", invite.auctionId))
  )
  return auctions.filter(
    (auction): auction is Doc<"auctions"> => auction !== null
  )
}

export const listAuctionsForAuthUser = query({
  args: { authUserId: v.string() },
  returns: v.array(sponsorAuctionListItemValidator),
  handler: async (ctx, args) => {
    const principal = await principalForAuthUser(ctx, args.authUserId)
    if (principal === null) return []
    const auctions = await invitedAuctions(ctx, principal.sponsor._id)
    return await Promise.all(
      auctions
        .filter((auction) => isSponsorVisibleAuctionState(auction.state))
        .map((auction) => mapAuction(ctx, auction, principal.sponsor._id))
    )
  },
})

async function auctionForSponsor(
  ctx: ReadCtx,
  auctionIdValue: string,
  sponsorId: Id<"sponsors">
) {
  const auctionId = ctx.db.normalizeId("auctions", auctionIdValue)
  if (auctionId === null) return null
  const [auction, invite] = await Promise.all([
    ctx.db.get("auctions", auctionId),
    ctx.db
      .query("auctionInvites")
      .withIndex("by_auction_id_and_sponsor_id", (q) =>
        q.eq("auctionId", auctionId).eq("sponsorId", sponsorId)
      )
      .unique(),
  ])
  if (
    auction === null ||
    invite === null ||
    !isSponsorVisibleAuctionState(auction.state)
  ) {
    return null
  }
  return auction
}

export const getAuctionForAuthUser = query({
  args: { authUserId: v.string(), auctionId: v.string() },
  returns: v.union(sponsorAuctionDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const principal = await principalForAuthUser(ctx, args.authUserId)
    if (principal === null) return null
    const auction = await auctionForSponsor(
      ctx,
      args.auctionId,
      principal.sponsor._id
    )
    if (auction === null) return null
    const [events, myBidState] = await Promise.all([
      ctx.db
        .query("bidEvents")
        .withIndex("by_auction_id_and_created_at", (q) =>
          q.eq("auctionId", auction._id)
        )
        .take(1_000),
      sponsorBidStateForSponsor(ctx, auction._id, principal.sponsor._id),
    ])
    const historyVisible = isBidHistoryVisibleToSponsor(auction)
    const sponsorPropertyStatus: "bidding" | "none" | "sponsor" =
      auction.state !== "closed"
        ? "bidding"
        : auction.winnerSponsorId === undefined
          ? "none"
          : "sponsor"
    return {
      auction: await mapAuction(ctx, auction, principal.sponsor._id),
      events: historyVisible
        ? events.map((event) => ({
            id: String(event._id),
            sponsorLabel:
              event.sponsorId === principal.sponsor._id
                ? "You"
                : "Another sponsor",
            isOwnBid: event.sponsorId === principal.sponsor._id,
            amountCents: event.amountCents,
            isAuto: event.isAuto,
            createdAt: event.createdAt,
          }))
        : [],
      bidHistoryVisible: historyVisible,
      sponsorPropertyStatus,
      myLastBidCents: myBidState?.latestAmountCents,
      myMaxBidCents: myBidState?.maxAmountCents,
      canBid: principal.permissions.canBid && auction.state === "active",
    }
  },
})

function normalizedCents(value: number, label: string) {
  const cents = Math.floor(value)
  if (!Number.isFinite(cents) || cents < 1) {
    fail("BAD_REQUEST", `${label} must be a positive amount.`)
  }
  return cents
}

async function placeBid(
  ctx: MutationCtx,
  args: {
    authUserId: string
    auctionId: string
    amountCents?: number
    maxAmountCents?: number
  }
) {
  const principal = await principalForAuthUser(ctx, args.authUserId)
  if (principal === null || !principal.permissions.canBid) {
    fail("FORBIDDEN", "You do not have permission to bid.")
  }
  const auction = await auctionForSponsor(
    ctx,
    args.auctionId,
    principal.sponsor._id
  )
  if (auction === null) fail("NOT_FOUND", "Auction not found.")
  const now = Date.now()
  if (auction.state !== "active" || now > auction.endsAt) {
    fail("FORBIDDEN", "Bidding is not open for this auction.")
  }

  // The canonical per-sponsor standings are the authoritative source for
  // leader/price resolution; `bidIntents` stays append-only for audit.
  const sponsorStates = await loadSponsorBidStates(ctx, auction._id)
  const ownState = sponsorStates.find(
    (state) => state.sponsorId === principal.sponsor._id
  )
  const statesWithout = (sponsorId: Id<"sponsors">) =>
    sponsorStates.filter((state) => state.sponsorId !== sponsorId)

  if (!isProxyAuctionFramework(auction.framework)) {
    if (args.amountCents === undefined || args.maxAmountCents !== undefined) {
      fail("BAD_REQUEST", "Enter a bid amount.")
    }
    const amountCents = normalizedCents(args.amountCents, "Bid")
    if (amountCents < auction.startPriceCents) {
      fail("BAD_REQUEST", "Bid is below the opening price.")
    }
    const intentId = await ctx.db.insert("bidIntents", {
      auctionId: auction._id,
      sponsorId: principal.sponsor._id,
      mode: "manual",
      amountCents,
      maxAmountCents: amountCents,
      isValid: true,
      createdAt: now,
    })
    const intentDoc = await ctx.db.get("bidIntents", intentId)
    if (intentDoc === null) fail("BAD_REQUEST", "Unable to resolve bid.")
    const ownNext = await recordSponsorBid(ctx, auction._id, intentDoc)
    const nextStates = [...statesWithout(principal.sponsor._id), ownNext]
    const leader = resolveAuctionBidStateFromSponsorStates({
      auction,
      states: nextStates,
    })
    if (leader.currentLeaderSponsorId === undefined) {
      fail("BAD_REQUEST", "Unable to resolve bid.")
    }
    await ctx.db.patch("auctions", auction._id, {
      currentPriceCents: leader.currentPriceCents,
      currentLeaderSponsorId: leader.currentLeaderSponsorId,
      currentLeaderMaxCents: leader.currentLeaderMaxCents,
      updatedAt: now,
    })
    return { currentPriceCents: auction.startPriceCents }
  }

  const currentPriceCents = auction.currentPriceCents ?? auction.startPriceCents
  const minimum = minNextBidCents(
    sponsorStates.length === 0 ? null : currentPriceCents,
    auction.startPriceCents,
    auction.proxyIncrementBrackets
  )
  const amountCents =
    args.amountCents === undefined
      ? (ownState?.latestAmountCents ?? minimum)
      : normalizedCents(args.amountCents, "Bid")
  const requestedMax =
    args.maxAmountCents === undefined
      ? undefined
      : normalizedCents(args.maxAmountCents, "Max bid")
  if (args.amountCents !== undefined && amountCents < minimum) {
    fail("BAD_REQUEST", "Bid is below the minimum next bid.")
  }
  if (requestedMax !== undefined && requestedMax < minimum) {
    fail("BAD_REQUEST", "Max bid is below the minimum next bid.")
  }
  const maxAmountCents = Math.max(
    amountCents,
    requestedMax ?? amountCents,
    ownState?.maxAmountCents ?? 0
  )
  const intentId = await ctx.db.insert("bidIntents", {
    auctionId: auction._id,
    sponsorId: principal.sponsor._id,
    mode: args.maxAmountCents === undefined ? "manual" : "proxy",
    amountCents,
    maxAmountCents,
    isValid: true,
    createdAt: now,
  })
  const intentDoc = await ctx.db.get("bidIntents", intentId)
  if (intentDoc === null) fail("BAD_REQUEST", "Unable to resolve bid.")
  const ownNext = await recordSponsorBid(ctx, auction._id, intentDoc)
  const nextStates = [...statesWithout(principal.sponsor._id), ownNext]
  const resolved = resolveProxyState(
    sponsorBidStatesToProxyContenders(nextStates),
    auction.startPriceCents,
    auction.proxyIncrementBrackets
  )
  if (resolved === null) fail("BAD_REQUEST", "Unable to resolve bid.")
  const effect = deriveProxyBidEffect({
    previous: {
      leaderSponsorId: auction.currentLeaderSponsorId,
      visiblePriceCents: currentPriceCents,
    },
    resolved,
    intent: {
      sponsorId: principal.sponsor._id,
      intentId,
      amountCents,
      isAmountExplicit: args.amountCents !== undefined,
      isMaxExplicit: args.maxAmountCents !== undefined,
    },
  })
  for (const event of effect.events) {
    await ctx.db.insert("bidEvents", {
      auctionId: auction._id,
      sponsorId: event.sponsorId,
      amountCents: event.amountCents,
      isAuto: event.isAuto,
      intentId: event.intentId,
      createdAt: now,
    })
  }
  const shouldExtend =
    auction.endsAt - now <= auction.antiSnipingWindowMs &&
    auction.antiSnipingExtendMs > 0
  const extendedEndsAt = shouldExtend
    ? auction.endsAt + auction.antiSnipingExtendMs
    : undefined
  let closureScheduledFunctionId = auction.closureScheduledFunctionId
  if (extendedEndsAt !== undefined) {
    if (closureScheduledFunctionId !== undefined) {
      await ctx.scheduler.cancel(closureScheduledFunctionId)
    }
    closureScheduledFunctionId = await ctx.scheduler.runAt(
      extendedEndsAt,
      internal.lifecycle.close,
      { auctionId: auction._id }
    )
    await ctx.scheduler.runAfter(0, internal.lifecycle.scheduleReminders, {
      auctionId: auction._id,
    })
  }
  await ctx.db.patch("auctions", auction._id, {
    currentPriceCents: effect.visiblePriceCents,
    currentLeaderSponsorId: resolved.leaderSponsorId,
    currentLeaderMaxCents: resolved.leaderMaxCents,
    endsAt: extendedEndsAt ?? auction.endsAt,
    closureScheduledFunctionId,
    updatedAt: now,
  })
  if (effect.outbidSponsorId !== undefined) {
    const outbidSponsorId = effect.outbidSponsorId
    const updatedAuction = await ctx.db.get("auctions", auction._id)
    if (updatedAuction !== null) {
      const latestNotice = await ctx.db
        .query("auctionOutbidNotices")
        .withIndex("by_auction_id_and_sponsor_id", (q) =>
          q.eq("auctionId", auction._id).eq("sponsorId", outbidSponsorId)
        )
        .order("desc")
        .first()
      if (latestNotice === null || latestNotice.sentAt <= now - 10 * 60_000) {
        const noticeId = await ctx.db.insert("auctionOutbidNotices", {
          auctionId: auction._id,
          sponsorId: outbidSponsorId,
          sentAt: now,
        })
        await enqueueAuctionEmail(ctx, {
          auction: updatedAuction,
          sponsorId: outbidSponsorId,
          emailType: "auction_ebay_outbid",
          dedupSuffix: String(noticeId),
        })
      }
    }
  }
  return { currentPriceCents: effect.visiblePriceCents, extendedEndsAt }
}

export const placeBidForAuthUser = mutation({
  args: {
    authUserId: v.string(),
    auctionId: v.string(),
    amountCents: v.number(),
  },
  returns: sponsorBidMutationResultValidator,
  handler: (ctx, args) => placeBid(ctx, args),
})

export const placeOrUpdateProxyMaxBidForAuthUser = mutation({
  args: {
    authUserId: v.string(),
    auctionId: v.string(),
    maxAmountCents: v.number(),
  },
  returns: sponsorBidMutationResultValidator,
  handler: (ctx, args) => placeBid(ctx, args),
})

export const listSponsorshipsForAuthUser = query({
  args: { authUserId: v.string() },
  returns: v.array(sponsorSponsorshipListItemValidator),
  handler: async (ctx, args) => {
    const principal = await principalForAuthUser(ctx, args.authUserId)
    if (principal === null) return []
    const [wonAuctions, overrides] = await Promise.all([
      ctx.db
        .query("auctions")
        .withIndex("by_winner_sponsor_id_and_state_and_updated_at", (q) =>
          q.eq("winnerSponsorId", principal.sponsor._id).eq("state", "closed")
        )
        .order("desc")
        .take(250),
      ctx.db
        .query("competitionSponsorOverrides")
        .withIndex("by_manual_sponsor_id", (q) =>
          q.eq("manualSponsorId", principal.sponsor._id)
        )
        .take(250),
    ])
    const manualCompetitionKeys = new Set(
      overrides
        .filter(
          (override) => override.manualSponsorPropertyStatus === "sponsor"
        )
        .map((override) => override.competitionKey)
    )
    const auctionByCompetition = new Map<string, (typeof wonAuctions)[number]>()
    for (const auction of wonAuctions) {
      if (!auctionByCompetition.has(auction.competitionKey)) {
        auctionByCompetition.set(auction.competitionKey, auction)
      }
    }
    const fromAuctions = [...auctionByCompetition.values()]
      .filter((auction) => !manualCompetitionKeys.has(auction.competitionKey))
      .map((auction) => ({
        competitionKey: auction.competitionKey,
        competitionName: auction.competitionSnapshot.summary.name,
        competitionSummary: auction.competitionSnapshot.summary,
        competitionSummarySource: auction.competitionSnapshot.source,
        lifecycle: resolveSponsorshipLifecycle({
          startDate: auction.competitionSnapshot.summary.startDate,
          endDate: auction.competitionSnapshot.summary.endDate,
        }),
        managementAuctionId: String(auction._id),
        acquiredVia: "auction_win" as const,
      }))
    const manual = overrides.flatMap((override) => {
      if (override.manualSponsorPropertyStatus !== "sponsor") return []
      const snapshot =
        override.competitionSnapshot ??
        auctionByCompetition.get(override.competitionKey)?.competitionSnapshot
      if (snapshot === undefined) return []
      return [
        {
          competitionKey: override.competitionKey,
          competitionName: snapshot.summary.name,
          competitionSummary: snapshot.summary,
          competitionSummarySource: snapshot.source,
          lifecycle: resolveSponsorshipLifecycle({
            startDate: snapshot.summary.startDate,
            endDate: snapshot.summary.endDate,
          }),
          acquiredVia: "manual_assignment" as const,
        },
      ]
    })
    return [...fromAuctions, ...manual].sort((left, right) =>
      compareSponsorshipCompetitionDates(
        {
          lifecycle: left.lifecycle,
          startDate: left.competitionSummary.startDate,
          endDate: left.competitionSummary.endDate,
        },
        {
          lifecycle: right.lifecycle,
          startDate: right.competitionSummary.startDate,
          endDate: right.competitionSummary.endDate,
        }
      )
    )
  },
})
