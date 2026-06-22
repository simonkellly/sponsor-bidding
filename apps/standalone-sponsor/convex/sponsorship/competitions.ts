import { ConvexError, v } from "convex/values"
import { components } from "../_generated/api"
import { action } from "../_generated/server"

export const refreshCompetitionSnapshot = action({
  args: { auctionId: v.string(), sessionToken: v.optional(v.string()) },
  returns: v.object({ status: v.string(), message: v.string() }),
  handler: async (ctx, args) => {
    if (args.sessionToken === undefined || args.sessionToken.length === 0) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Sponsor access is required.",
      })
    }
    // Better Auth's adapter is intentionally isolated in its own component.
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- adapter boundary
    const session: object | null = await ctx.runQuery(
      components.sponsorAuth.adapter.findOne,
      {
        model: "session",
        where: [
          { field: "token", value: args.sessionToken },
          { field: "expiresAt", operator: "gt", value: Date.now() },
        ],
      }
    )
    if (
      session === null ||
      !("userId" in session) ||
      typeof session.userId !== "string"
    ) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Sponsor access is required.",
      })
    }
    const auction = await ctx.runQuery(
      components.sponsorship.portal.getAuctionForAuthUser,
      { authUserId: session.userId, auctionId: args.auctionId }
    )
    if (auction === null) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Sponsor access is required.",
      })
    }
    return auction.auction.competitionSummarySource === "wca"
      ? {
          status: "ready",
          message: "Using the latest stored WCA competition summary.",
        }
      : {
          status: "missing_wca_link",
          message: "Competition is not linked to WCA.",
        }
  },
})
