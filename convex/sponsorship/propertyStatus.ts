import { v } from "convex/values"
import { components } from "@/convex/_generated/api"
import { mutation, query } from "@/convex/_generated/server"
import {
  canAccessSponsorPortalAdminForUser,
  requireSponsorPortalAdmin,
} from "@/convex/permissions/principal"
import { requireCompetitionForRead } from "@/convex/competitions/access"
import { actorKeyForUser } from "./actorKey"
import { buildHostSnapshot } from "./competitionSnapshot"

const sponsorPropertyStatus = v.union(
  v.literal("not_offered"),
  v.literal("bidding"),
  v.literal("none"),
  v.literal("sponsor")
)

export const getForCompetition = query({
  args: { competitionId: v.id("competitions") },
  returns: v.object({
    status: sponsorPropertyStatus,
    isManualOverride: v.boolean(),
    winnerSponsorId: v.optional(v.string()),
    winnerSponsorName: v.optional(v.string()),
    settlementAmountCents: v.optional(v.number()),
  }),
  handler: async (ctx, args) => {
    const { principal } = await requireCompetitionForRead(
      ctx,
      args.competitionId
    )
    const canManageSponsor = canAccessSponsorPortalAdminForUser(principal)
    const status = await ctx.runQuery(
      components.sponsorship.admin.competitions.getCompetitionSponsorshipStatus,
      { competitionKey: String(args.competitionId) }
    )
    const isManualOverride = status.source === "manual"
    return {
      status: status.status,
      isManualOverride: canManageSponsor && isManualOverride,
      winnerSponsorId: canManageSponsor ? status.sponsorId : undefined,
      winnerSponsorName: canManageSponsor ? status.sponsorName : undefined,
      settlementAmountCents: canManageSponsor
        ? status.settlementAmountCents
        : undefined,
    }
  },
})

export const setManualOverride = mutation({
  args: {
    competitionId: v.id("competitions"),
    status: v.union(sponsorPropertyStatus, v.null()),
    manualSponsorId: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await requireSponsorPortalAdmin(ctx)
    const competition = await ctx.db.get("competitions", args.competitionId)
    await ctx.runMutation(
      components.sponsorship.admin.competitions
        .setCompetitionSponsorshipOverride,
      {
        actorKey: actorKeyForUser(userId),
        competitionKey: String(args.competitionId),
        status: args.status,
        sponsorId: args.manualSponsorId ?? undefined,
        snapshot:
          competition === null ? undefined : buildHostSnapshot(competition),
      }
    )
    return null
  },
})
