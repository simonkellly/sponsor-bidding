import { getAuthUserId } from "@convex-dev/auth/server"
import { fetchWcaCompetitionSummary } from "@si/sponsorship/wca"
import { sponsorshipAdminCompetitionOptionValidator } from "@si/sponsorship/api/validators"
import { ConvexError, v } from "convex/values"
import { components, internal } from "@/convex/_generated/api"
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type ActionCtx,
  type MutationCtx,
} from "@/convex/_generated/server"
import { requireSponsorPortalAdmin } from "@/convex/permissions/principal"
import { resolveWcaBaseUrl } from "@/convex/deploymentContext"
import { buildHostSnapshot } from "./competitionSnapshot"

const ADMIN_COMPETITION_LIMIT = 1_000

export async function scheduleCompetitionSnapshotRefresh(
  ctx: MutationCtx,
  auctionId: string
): Promise<void> {
  await ctx.scheduler.runAfter(
    0,
    internal.sponsorship.competitions.refreshCompetitionSnapshotInternal,
    { auctionId }
  )
}

export const listAdminOptions = query({
  args: {},
  returns: v.array(sponsorshipAdminCompetitionOptionValidator),
  handler: async (ctx) => {
    await requireSponsorPortalAdmin(ctx)
    const competitions = (
      await ctx.db
        .query("competitions")
        .order("desc")
        .take(ADMIN_COMPETITION_LIMIT)
    ).sort((left, right) =>
      (left.compDates.from ?? "").localeCompare(right.compDates.from ?? "")
    )
    return competitions.map((competition) => {
      const snapshot = buildHostSnapshot(competition)
      return {
        id: String(competition._id),
        key: String(competition._id),
        source: snapshot.source,
        summary: snapshot.summary,
      }
    })
  },
})

const refreshContext = v.union(
  v.object({
    competitionKey: v.string(),
    wcaCompetitionId: v.optional(v.string()),
    hasWcaSnapshot: v.boolean(),
  }),
  v.null()
)

export const getRefreshContextInternal = internalQuery({
  args: { auctionId: v.string() },
  returns: refreshContext,
  handler: async (ctx, args) => {
    const detail: {
      auction: {
        competitionKey: string
        competitionSnapshot: { source: string }
      }
    } | null = await ctx.runQuery(
      components.sponsorship.admin.auctions.getAuction,
      {
        auctionId: args.auctionId,
      }
    )
    if (detail === null) return null
    const competitionId = ctx.db.normalizeId(
      "competitions",
      detail.auction.competitionKey
    )
    const competition =
      competitionId === null
        ? null
        : await ctx.db.get("competitions", competitionId)
    return {
      competitionKey: detail.auction.competitionKey,
      wcaCompetitionId: competition?.wcaCompetitionId,
      hasWcaSnapshot: detail.auction.competitionSnapshot.source === "wca",
    }
  },
})

export const setAuctionSnapshotInternal = internalMutation({
  args: {
    auctionId: v.string(),
    competitionKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const competitionId = ctx.db.normalizeId(
      "competitions",
      args.competitionKey
    )
    const competition =
      competitionId === null
        ? null
        : await ctx.db.get("competitions", competitionId)
    if (competition === null) return null
    await ctx.runMutation(
      components.sponsorship.admin.auctions.setAuctionSnapshot,
      {
        auctionId: args.auctionId,
        snapshot: buildHostSnapshot(competition),
        onlyIfNotWca: true,
      }
    )
    return null
  },
})

async function runSnapshotRefresh(
  ctx: ActionCtx,
  auctionId: string
): Promise<{ status: string; message: string }> {
  const context = await ctx.runQuery(
    internal.sponsorship.competitions.getRefreshContextInternal,
    { auctionId }
  )
  if (context === null)
    return { status: "not_found", message: "Auction not found." }
  if (context.wcaCompetitionId === undefined) {
    await ctx.runMutation(
      internal.sponsorship.competitions.setAuctionSnapshotInternal,
      { auctionId, competitionKey: context.competitionKey }
    )
    return {
      status: "missing_wca_link",
      message: "Competition is not linked to WCA.",
    }
  }
  const summary = await fetchWcaCompetitionSummary({
    baseUrl: resolveWcaBaseUrl(),
    competitionId: context.wcaCompetitionId,
  }).catch(() => null)
  if (summary === null) {
    if (context.hasWcaSnapshot) {
      return {
        status: "ready",
        message: "Using the latest cached WCA competition summary.",
      }
    }
    await ctx.runMutation(
      internal.sponsorship.competitions.setAuctionSnapshotInternal,
      { auctionId, competitionKey: context.competitionKey }
    )
    return {
      status: "fetch_failed",
      message: "Could not fetch WCA competition details right now.",
    }
  }
  await ctx.runMutation(
    components.sponsorship.admin.auctions.setAuctionSnapshot,
    {
      auctionId,
      snapshot: { summary, source: "wca", fetchedAt: Date.now() },
    }
  )
  return { status: "ready", message: "Competition details synced from WCA." }
}

export const refreshCompetitionSnapshotInternal = internalAction({
  args: { auctionId: v.string() },
  returns: v.object({ status: v.string(), message: v.string() }),
  handler: async (ctx, args) => {
    return await runSnapshotRefresh(ctx, args.auctionId)
  },
})

async function sponsorCanAccessAuction(
  ctx: ActionCtx,
  sessionToken: string,
  auctionId: string
): Promise<boolean> {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
  const session: object | null = await ctx.runQuery(
    components.sponsorAuth.adapter.findOne,
    {
      model: "session",
      where: [
        { field: "token", value: sessionToken },
        { field: "expiresAt", operator: "gt", value: Date.now() },
      ],
    }
  )
  if (
    typeof session !== "object" ||
    session === null ||
    !("userId" in session) ||
    typeof session.userId !== "string"
  ) {
    return false
  }
  const auction = await ctx.runQuery(
    components.sponsorship.portal.getAuctionForAuthUser,
    { authUserId: session.userId, auctionId }
  )
  return auction !== null
}

export const refreshCompetitionSnapshot = action({
  args: { auctionId: v.string(), sessionToken: v.optional(v.string()) },
  returns: v.object({ status: v.string(), message: v.string() }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId !== null) {
      const isManager: boolean = await ctx.runQuery(
        internal.permissions.queries.canAccessSponsorPortalAdminForUserId,
        { userId }
      )
      if (isManager) return await runSnapshotRefresh(ctx, args.auctionId)
    }
    if (
      args.sessionToken !== undefined &&
      args.sessionToken.length > 0 &&
      (await sponsorCanAccessAuction(ctx, args.sessionToken, args.auctionId))
    ) {
      return await runSnapshotRefresh(ctx, args.auctionId)
    }
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Sponsorship manager access is required.",
    })
  },
})
