import {
  authUserIdForSession as sharedAuthUserIdForSession,
  ensureSponsorAuthUser as sharedEnsureSponsorAuthUser,
  revokeSponsorAuthSessions as sharedRevokeSponsorAuthSessions,
  syncSponsorAuthUserProfile as sharedSyncSponsorAuthUserProfile,
} from "@si/sponsorship/server/sponsor-auth-adapter"
import { components } from "@/convex/_generated/api"
import type { MutationCtx, QueryCtx } from "@/convex/_generated/server"

// Thin host binding around the shared Better Auth adapter helpers; the logic
// lives in @si/sponsorship so HQ and standalone cannot drift.
export const authUserIdForSession = (
  ctx: MutationCtx | QueryCtx,
  token: string
) => sharedAuthUserIdForSession(ctx, components.sponsorAuth.adapter, token)

export const ensureSponsorAuthUser = (
  ctx: MutationCtx,
  input: { email: string; name: string }
) => sharedEnsureSponsorAuthUser(ctx, components.sponsorAuth.adapter, input)

export const revokeSponsorAuthSessions = (
  ctx: MutationCtx,
  authUserId: string
) =>
  sharedRevokeSponsorAuthSessions(
    ctx,
    components.sponsorAuth.adapter,
    authUserId
  )

export const syncSponsorAuthUserProfile = (
  ctx: MutationCtx,
  input: {
    authUserId: string
    name: string
    email: string
    avatarUrl?: string
  }
) =>
  sharedSyncSponsorAuthUserProfile(ctx, components.sponsorAuth.adapter, input)
