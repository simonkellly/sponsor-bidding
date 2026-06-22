import { v } from "convex/values"
import { mutation, query } from "../_generated/server"
import {
  competitionSnapshot,
  competitionSponsorshipStatusView,
} from "../validators"
import { badRequest, notFound } from "./shared"

export const getCompetitionSponsorshipStatus = query({
  args: { competitionKey: v.string() },
  returns: competitionSponsorshipStatusView,
  handler: async (ctx, args) => {
    const override = await ctx.db
      .query("competitionSponsorOverrides")
      .withIndex("by_competition_key", (q) =>
        q.eq("competitionKey", args.competitionKey)
      )
      .unique()
    if (override?.manualSponsorPropertyStatus !== undefined) {
      const sponsor =
        override.manualSponsorId === undefined
          ? null
          : await ctx.db.get("sponsors", override.manualSponsorId)
      return {
        competitionKey: args.competitionKey,
        status: override.manualSponsorPropertyStatus,
        sponsorId:
          override.manualSponsorId === undefined
            ? undefined
            : String(override.manualSponsorId),
        sponsorName: sponsor?.name,
        source: "manual" as const,
      }
    }
    const auctions = await ctx.db
      .query("auctions")
      .withIndex("by_competition_key", (q) =>
        q.eq("competitionKey", args.competitionKey)
      )
      .take(1_000)
    const active = auctions.find(
      (auction) => auction.state === "active" || auction.state === "scheduled"
    )
    if (active !== undefined) {
      return {
        competitionKey: args.competitionKey,
        status: "bidding" as const,
        source: "auction" as const,
      }
    }
    const closed = [...auctions]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .find((auction) => auction.state === "closed")
    if (closed === undefined) {
      return {
        competitionKey: args.competitionKey,
        status: "not_offered" as const,
        source: "none" as const,
      }
    }
    const sponsor =
      closed.winnerSponsorId === undefined
        ? null
        : await ctx.db.get("sponsors", closed.winnerSponsorId)
    const status: "none" | "sponsor" =
      closed.winnerSponsorId === undefined ? "none" : "sponsor"
    return {
      competitionKey: args.competitionKey,
      status,
      sponsorId:
        closed.winnerSponsorId === undefined
          ? undefined
          : String(closed.winnerSponsorId),
      sponsorName: sponsor?.name,
      settlementAmountCents: closed.settlementAmountCents,
      source: "auction" as const,
    }
  },
})

export const setCompetitionSponsorshipOverride = mutation({
  args: {
    actorKey: v.string(),
    competitionKey: v.string(),
    status: v.union(
      v.literal("not_offered"),
      v.literal("bidding"),
      v.literal("none"),
      v.literal("sponsor"),
      v.null()
    ),
    sponsorId: v.optional(v.string()),
    snapshot: v.optional(competitionSnapshot),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("competitionSponsorOverrides")
      .withIndex("by_competition_key", (q) =>
        q.eq("competitionKey", args.competitionKey)
      )
      .unique()
    if (args.status === null) {
      if (existing !== null) await ctx.db.delete(existing._id)
      return null
    }
    const sponsorId =
      args.sponsorId === undefined
        ? undefined
        : ctx.db.normalizeId("sponsors", args.sponsorId)
    if (args.sponsorId !== undefined && sponsorId === null) {
      notFound("Sponsor not found.")
    }
    if (sponsorId !== undefined && sponsorId !== null) {
      if ((await ctx.db.get("sponsors", sponsorId)) === null) {
        notFound("Sponsor not found.")
      }
    }
    if (
      args.status === "sponsor" &&
      (sponsorId === undefined || sponsorId === null)
    ) {
      badRequest("A sponsor is required for a manual sponsorship.")
    }
    const manualSponsorId =
      args.status === "sponsor" && sponsorId !== undefined && sponsorId !== null
        ? sponsorId
        : undefined
    const value = {
      competitionKey: args.competitionKey,
      competitionSnapshot: args.snapshot,
      manualSponsorPropertyStatus: args.status,
      manualSponsorId,
      updatedByKey: args.actorKey,
      updatedAt: Date.now(),
    }
    if (existing === null) {
      await ctx.db.insert("competitionSponsorOverrides", value)
    } else {
      await ctx.db.patch("competitionSponsorOverrides", existing._id, value)
    }
    return null
  },
})
