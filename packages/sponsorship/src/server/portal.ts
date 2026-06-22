import type {
  GenericDataModel,
  MutationBuilder,
  QueryBuilder,
} from "convex/server"
import { ConvexError, v } from "convex/values"
import {
  sponsorAuctionDetailValidator,
  sponsorAuctionListItemValidator,
  sponsorBidMutationResultValidator,
  sponsorProfileValidator,
  sponsorSponsorshipListItemValidator,
} from "../api/validators"
import type { ComponentApi } from "../component/_generated/component"
import {
  authUserIdForSession,
  type SponsorAuthAdapter,
} from "./sponsorAuthAdapter"
import { sanitizeText } from "../domain/text"

interface SponsorComponents {
  /** The mounted `@si/sponsorship` component (`components.sponsorship`). */
  sponsorship: ComponentApi
  /** The mounted Better Auth component adapter (`components.sponsorAuth`). */
  sponsorAuth: { adapter: SponsorAuthAdapter }
}

interface HostBuilders<DM extends GenericDataModel> {
  query: QueryBuilder<DM, "public">
  mutation: MutationBuilder<DM, "public">
}

type PortalDeps<DM extends GenericDataModel> = HostBuilders<DM> &
  SponsorComponents

function isConvexErrorWithCode(
  error: Error
): error is ConvexError<{ code: string; message: string }> {
  return error instanceof ConvexError
}

export function isExpectedSponsorAccessError(error: Error): boolean {
  if (!isConvexErrorWithCode(error)) return false
  return (
    error.data.code === "UNAUTHENTICATED" || error.data.code === "FORBIDDEN"
  )
}

/**
 * Build the host-facing sponsor portal API. Every host exposes these exact
 * paths (`sponsorship/portal:*`); the only host-specific input is its own
 * `query`/`mutation` builders and mounted components. Keeping the single
 * implementation here is what guarantees the two hosts cannot drift.
 */
export function createSponsorPortalApi<DM extends GenericDataModel>(
  deps: PortalDeps<DM>
) {
  const { query, mutation, sponsorship, sponsorAuth } = deps
  const adapter = sponsorAuth.adapter

  const listAuctions = query({
    args: { sessionToken: v.string() },
    returns: v.array(sponsorAuctionListItemValidator),
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      return await ctx.runQuery(sponsorship.portal.listAuctionsForAuthUser, {
        authUserId,
      })
    },
  })

  const getAuction = query({
    args: { sessionToken: v.string(), auctionId: v.string() },
    returns: v.union(sponsorAuctionDetailValidator, v.null()),
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      return await ctx.runQuery(sponsorship.portal.getAuctionForAuthUser, {
        authUserId,
        auctionId: args.auctionId,
      })
    },
  })

  const placeBid = mutation({
    args: {
      sessionToken: v.string(),
      auctionId: v.string(),
      amountCents: v.number(),
    },
    returns: sponsorBidMutationResultValidator,
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      return await ctx.runMutation(sponsorship.portal.placeBidForAuthUser, {
        authUserId,
        auctionId: args.auctionId,
        amountCents: args.amountCents,
      })
    },
  })

  const setMaxBid = mutation({
    args: {
      sessionToken: v.string(),
      auctionId: v.string(),
      maxAmountCents: v.number(),
    },
    returns: sponsorBidMutationResultValidator,
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      return await ctx.runMutation(
        sponsorship.portal.placeOrUpdateProxyMaxBidForAuthUser,
        {
          authUserId,
          auctionId: args.auctionId,
          maxAmountCents: args.maxAmountCents,
        }
      )
    },
  })

  const listMySponsorships = query({
    args: { sessionToken: v.string() },
    returns: v.array(sponsorSponsorshipListItemValidator),
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      return await ctx.runQuery(
        sponsorship.portal.listSponsorshipsForAuthUser,
        { authUserId }
      )
    },
  })

  return { listAuctions, getAuction, placeBid, setMaxBid, listMySponsorships }
}

/**
 * Build the host-facing sponsor auth API (`sponsorship/auth:*`). Shared for the
 * same reason as the portal API above.
 */
export function createSponsorAuthApi<DM extends GenericDataModel>(
  deps: PortalDeps<DM>
) {
  const { query, mutation, sponsorship, sponsorAuth } = deps
  const adapter = sponsorAuth.adapter

  const me = query({
    args: { sessionToken: v.string() },
    returns: v.union(sponsorProfileValidator, v.null()),
    handler: async (ctx, args) => {
      try {
        const authUserId = await authUserIdForSession(
          ctx,
          adapter,
          args.sessionToken
        )
        const profile = await ctx.runQuery(
          sponsorship.portal.profileForAuthUser,
          {
            authUserId,
          }
        )
        if (profile === null) return null
        // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
        const user: object | null = await ctx.runQuery(adapter.findOne, {
          model: "user",
          where: [{ field: "_id", value: authUserId }],
        })
        const displayName =
          user !== null && "name" in user && typeof user.name === "string"
            ? user.name.trim()
            : ""
        return displayName.length === 0
          ? profile
          : { ...profile, sponsor: { ...profile.sponsor, name: displayName } }
      } catch (error) {
        if (error instanceof Error && isExpectedSponsorAccessError(error)) {
          return null
        }
        throw error
      }
    },
  })

  const updateDisplayName = mutation({
    args: { sessionToken: v.string(), displayName: v.string() },
    returns: v.object({ name: v.string() }),
    handler: async (ctx, args) => {
      const authUserId = await authUserIdForSession(
        ctx,
        adapter,
        args.sessionToken
      )
      const name = sanitizeText(args.displayName)
      if (name.length === 0) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: "Display name cannot be empty.",
        })
      }
      await ctx.runMutation(adapter.updateOne, {
        input: {
          model: "user",
          where: [{ field: "_id", value: authUserId }],
          update: { name, updatedAt: Date.now() },
        },
      })
      return { name }
    },
  })

  return { me, updateDisplayName }
}
