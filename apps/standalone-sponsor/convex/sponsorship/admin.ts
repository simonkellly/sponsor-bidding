import { createSponsorAdminApi } from "@si/sponsorship/server/admin"
import { components } from "../_generated/api"
import { mutation, query } from "../_generated/server"
import type { MutationCtx } from "../_generated/server"
import { ConvexError } from "convex/values"
import { requireAdmin } from "../admins"
import {
  ensureSponsorAuthUser,
  revokeSponsorAuthSessions,
  syncSponsorAuthUserProfile,
} from "../sponsorAuth/accounts"

// The standalone host exposes the same `sponsorship/admin:*` surface as HQ. It
// authorizes via WCA admin auth and resolves snapshots from its host-owned
// competitions table. Everything else lives in @si/sponsorship so the two
// hosts cannot drift.
async function competitionSnapshot(ctx: MutationCtx, competitionKey: string) {
  const competition = await ctx.db
    .query("competitions")
    .withIndex("by_key", (q) => q.eq("key", competitionKey))
    .unique()
  if (competition === null) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Competition not found.",
    })
  }
  return {
    summary: competition.summary,
    source: competition.source,
    fetchedAt: competition.lastSyncedAt ?? competition.updatedAt,
  }
}

export const {
  listSponsors,
  createSponsor,
  updateSponsor,
  sendAccessEmail,
  revokeSessions,
  listContacts,
  createContact,
  updateContact,
  setPrimaryContact,
  sendContactAccessEmail,
  revokeContactSessions,
  listAuctions,
  getAuction,
  createAuction,
  updateAuction,
  publishAuction,
  closeAuction,
  removeAuction,
  getCompetitionSponsorshipStatus,
  getCompetitionSponsorshipStatuses,
  setCompetitionSponsorshipOverride,
} = createSponsorAdminApi({
  query,
  mutation,
  sponsorship: components.sponsorship,
  auth: {
    actorKey: async (ctx) =>
      `wca:${String((await requireAdmin(ctx)).admin.wcaUserId)}`,
    ensureAuthUser: ensureSponsorAuthUser,
    revokeSessions: revokeSponsorAuthSessions,
    syncUser: syncSponsorAuthUserProfile,
  },
  competitions: {
    auctionSnapshot: (ctx, { competitionKey }) =>
      competitionSnapshot(ctx, competitionKey),
    overrideSnapshot: (ctx, { competitionKey }) =>
      competitionSnapshot(ctx, competitionKey),
  },
})
