import { createSponsorAdminApi } from "@si/sponsorship/server/admin"
import { ConvexError } from "convex/values"
import { components } from "@/convex/_generated/api"
import { mutation, query } from "@/convex/_generated/server"
import { requireSponsorPortalAdmin } from "@/convex/permissions/principal"
import {
  ensureSponsorAuthUser,
  revokeSponsorAuthSessions,
  syncSponsorAuthUserProfile,
} from "./accounts"
import { actorKeyForUser } from "./actorKey"
import { buildHostSnapshot } from "./competitionSnapshot"
import { scheduleCompetitionSnapshotRefresh } from "./competitions"

// HQ exposes the shared `sponsorship/admin:*` surface. The only host-specific
// behaviour is team auth, audit identity, and rebuilding competition snapshots
// from the HQ competitions table; everything else lives in @si/sponsorship.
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
      actorKeyForUser(await requireSponsorPortalAdmin(ctx)),
    ensureAuthUser: ensureSponsorAuthUser,
    revokeSessions: revokeSponsorAuthSessions,
    syncUser: syncSponsorAuthUserProfile,
  },
  competitions: {
    auctionSnapshot: async (ctx, { competitionKey }) => {
      const competitionId = ctx.db.normalizeId("competitions", competitionKey)
      const competition =
        competitionId === null
          ? null
          : await ctx.db.get("competitions", competitionId)
      if (competition === null) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: "Competition not found.",
        })
      }
      return buildHostSnapshot(competition)
    },
    onAuctionCreated: scheduleCompetitionSnapshotRefresh,
    overrideSnapshot: async (ctx, { competitionKey, snapshot }) => {
      if (snapshot !== undefined) return snapshot
      const competitionId = ctx.db.normalizeId("competitions", competitionKey)
      const competition =
        competitionId === null
          ? null
          : await ctx.db.get("competitions", competitionId)
      return competition === null ? undefined : buildHostSnapshot(competition)
    },
  },
})
