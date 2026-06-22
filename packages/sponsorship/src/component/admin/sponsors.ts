import { v } from "convex/values"
import { resolveAuctionBidStateFromSponsorStates } from "../../domain/auction-state"
import type { Doc } from "../_generated/dataModel"
import {
  loadSponsorBidStates,
  removeSponsorBidState,
  sponsorBidStateRowsForSponsor,
} from "../bidState"
import { mutation, query } from "../_generated/server"
import { enqueueAccessEmail } from "../emailOutbox"
import { contactAdminView, sponsorAdminView } from "../validators"
import {
  assertAuthUserLinkAvailable,
  badRequest,
  ensurePrimaryContactDoc,
  mapContactView,
  notFound,
  requireSanitizedText,
  requireValidEmail,
  syncSponsorFromPrimaryContact,
} from "./shared"
import { normalizeOptionalText } from "../../domain/text"

export const listSponsors = query({
  args: {},
  returns: v.array(sponsorAdminView),
  handler: async (ctx) => {
    const sponsors = await ctx.db
      .query("sponsors")
      .withIndex("by_name")
      .take(1_000)
    return sponsors.map((sponsor) => ({
      id: String(sponsor._id),
      name: sponsor.name,
      email: sponsor.email,
      avatarUrl: sponsor.avatarUrl,
      authUserId: sponsor.authUserId,
      active: sponsor.active,
      lastAccessEmailSentAt: sponsor.lastAccessEmailSentAt,
      updatedAt: sponsor.updatedAt,
    }))
  },
})

export const getSponsor = query({
  args: { sponsorId: v.string() },
  returns: v.union(sponsorAdminView, v.null()),
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    const sponsor =
      sponsorId === null ? null : await ctx.db.get("sponsors", sponsorId)
    return sponsor === null
      ? null
      : {
          id: String(sponsor._id),
          name: sponsor.name,
          email: sponsor.email,
          avatarUrl: sponsor.avatarUrl,
          authUserId: sponsor.authUserId,
          active: sponsor.active,
          lastAccessEmailSentAt: sponsor.lastAccessEmailSentAt,
          updatedAt: sponsor.updatedAt,
        }
  },
})

export const createSponsor = mutation({
  args: {
    actorKey: v.string(),
    name: v.string(),
    email: v.string(),
    avatarUrl: v.optional(v.string()),
    authUserId: v.optional(v.string()),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const name = requireSanitizedText(args.name, "Sponsor name")
    const email = args.email.trim()
    const emailNormalized = requireValidEmail(email, "sponsor email address")
    const existing = await ctx.db
      .query("sponsors")
      .withIndex("by_email_normalized", (q) =>
        q.eq("emailNormalized", emailNormalized)
      )
      .unique()
    if (existing !== null)
      badRequest("A sponsor with this email already exists.")
    const contactWithEmail = await ctx.db
      .query("sponsorContacts")
      .withIndex("by_email_normalized", (q) =>
        q.eq("emailNormalized", emailNormalized)
      )
      .unique()
    if (contactWithEmail !== null) {
      badRequest("This email is already used by a sponsor contact.")
    }
    await assertAuthUserLinkAvailable(ctx, args.authUserId)
    const now = Date.now()
    const id = await ctx.db.insert("sponsors", {
      name,
      email,
      emailNormalized,
      avatarUrl: normalizeOptionalText(args.avatarUrl),
      authUserId: args.authUserId,
      active: true,
      createdByKey: args.actorKey,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    await ctx.db.insert("sponsorContacts", {
      sponsorId: id,
      name,
      email,
      emailNormalized,
      authUserId: args.authUserId,
      active: true,
      isPrimary: true,
      receivesCc: false,
      portalAccess: args.authUserId !== undefined,
      canBid: true,
      createdByKey: args.actorKey,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    return String(id)
  },
})

export const updateSponsor = mutation({
  args: {
    actorKey: v.string(),
    sponsorId: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    const sponsor =
      sponsorId === null ? null : await ctx.db.get("sponsors", sponsorId)
    if (sponsor === null || sponsorId === null) notFound("Sponsor not found.")
    const patch: Partial<Doc<"sponsors">> = {
      updatedByKey: args.actorKey,
      updatedAt: Date.now(),
    }
    let nextName = sponsor.name
    let nextEmailNormalized = sponsor.emailNormalized
    if (args.name !== undefined) {
      const name = requireSanitizedText(args.name, "Sponsor name")
      patch.name = name
      nextName = name
    }
    if (args.email !== undefined) {
      const email = args.email.trim()
      const emailNormalized = requireValidEmail(email, "sponsor email address")
      if (emailNormalized !== sponsor.emailNormalized) {
        const duplicate = await ctx.db
          .query("sponsors")
          .withIndex("by_email_normalized", (q) =>
            q.eq("emailNormalized", emailNormalized)
          )
          .unique()
        if (duplicate !== null && duplicate._id !== sponsorId) {
          badRequest("A sponsor with this email already exists.")
        }
        const contactWithEmail = await ctx.db
          .query("sponsorContacts")
          .withIndex("by_email_normalized", (q) =>
            q.eq("emailNormalized", emailNormalized)
          )
          .unique()
        if (
          contactWithEmail !== null &&
          contactWithEmail.sponsorId !== sponsorId
        ) {
          badRequest("This email is already used by a sponsor contact.")
        }
      }
      patch.email = email
      patch.emailNormalized = emailNormalized
      nextEmailNormalized = emailNormalized
    }
    if (args.avatarUrl !== undefined) {
      patch.avatarUrl = normalizeOptionalText(args.avatarUrl)
    }
    if (args.active !== undefined) patch.active = args.active
    if (args.active === false && sponsor.active) {
      const contacts = await ctx.db
        .query("sponsorContacts")
        .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsorId))
        .take(1_000)
      await Promise.all(
        contacts
          .filter((contact) => contact.active || contact.portalAccess)
          .map((contact) =>
            ctx.db.patch("sponsorContacts", contact._id, {
              active: false,
              portalAccess: false,
              updatedByKey: args.actorKey,
              updatedAt: Date.now(),
            })
          )
      )
      // A sponsor holds one canonical standing per auction they have bid in,
      // so this enumerates every affected auction without scanning unbounded
      // bid history.
      const affectedRows = await sponsorBidStateRowsForSponsor(ctx, sponsorId)
      for (const row of affectedRows) {
        const auction = await ctx.db.get("auctions", row.auctionId)
        // Keep the append-only intent log consistent for audit/history.
        const sponsorIntents = await ctx.db
          .query("bidIntents")
          .withIndex("by_auction_id_and_sponsor_id", (q) =>
            q.eq("auctionId", row.auctionId).eq("sponsorId", sponsorId)
          )
          .take(10_000)
        for (const intent of sponsorIntents) {
          if (intent.isValid) {
            await ctx.db.patch("bidIntents", intent._id, { isValid: false })
          }
        }
        await removeSponsorBidState(ctx, row.auctionId, sponsorId)
        if (auction === null || auction.state === "closed") continue
        const leader = resolveAuctionBidStateFromSponsorStates({
          auction,
          states: await loadSponsorBidStates(ctx, row.auctionId),
        })
        await ctx.db.patch("auctions", row.auctionId, {
          currentLeaderSponsorId: leader.currentLeaderSponsorId,
          currentLeaderMaxCents: leader.currentLeaderMaxCents,
          currentPriceCents: leader.currentPriceCents,
          updatedByKey: args.actorKey,
          updatedAt: Date.now(),
        })
      }
    }
    await ctx.db.patch("sponsors", sponsorId, patch)
    if (args.name !== undefined || args.email !== undefined) {
      const primary = await ensurePrimaryContactDoc(ctx, sponsor, args.actorKey)
      await ctx.db.patch("sponsorContacts", primary._id, {
        name: nextName,
        email: args.email === undefined ? primary.email : args.email.trim(),
        emailNormalized: nextEmailNormalized,
        updatedByKey: args.actorKey,
        updatedAt: Date.now(),
      })
    }
    return null
  },
})

export const ensurePrimaryContact = mutation({
  args: { actorKey: v.string(), sponsorId: v.string() },
  returns: contactAdminView,
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    const sponsor =
      sponsorId === null ? null : await ctx.db.get("sponsors", sponsorId)
    if (sponsor === null) notFound("Active sponsor not found.")
    if (!sponsor.active) notFound("Active sponsor not found.")
    const contact = await ensurePrimaryContactDoc(ctx, sponsor, args.actorKey)
    return mapContactView(contact)
  },
})

export const sendAccessEmail = mutation({
  args: {
    actorKey: v.string(),
    sponsorId: v.string(),
    authUserId: v.string(),
  },
  returns: v.object({ sentTo: v.string() }),
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    const sponsor =
      sponsorId === null ? null : await ctx.db.get("sponsors", sponsorId)
    if (sponsor === null || sponsorId === null) {
      notFound("Active sponsor not found.")
    }
    if (!sponsor.active) notFound("Active sponsor not found.")
    const primary = await ensurePrimaryContactDoc(ctx, sponsor, args.actorKey)
    if (!primary.active) badRequest("Primary sponsor contact is archived.")
    await assertAuthUserLinkAvailable(ctx, args.authUserId, {
      sponsorId,
      contactId: primary._id,
    })
    const now = Date.now()
    await ctx.db.patch("sponsorContacts", primary._id, {
      portalAccess: true,
      authUserId: args.authUserId,
      lastAccessEmailSentAt: now,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    const refreshed =
      (await ctx.db.get("sponsorContacts", primary._id)) ?? primary
    await syncSponsorFromPrimaryContact(
      ctx,
      sponsorId,
      refreshed,
      args.actorKey
    )
    await ctx.db.patch("sponsors", sponsorId, {
      lastAccessEmailSentAt: now,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    await enqueueAccessEmail(ctx, { sponsor, contact: refreshed })
    return { sentTo: refreshed.email }
  },
})
