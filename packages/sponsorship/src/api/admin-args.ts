import type { ObjectType } from "convex/values"
import { v } from "convex/values"
import {
  competitionSnapshot,
  createAuctionFields,
  updateAuctionFields,
} from "../component/validators"

// Single source of truth for the host-facing admin contract arguments. Both the
// shared host factory (`server/admin`) and the frontend function references
// (`api/admin`) derive from these records, so the runtime validators and the
// compile-time shapes can never drift between HQ and the standalone host.

export const createSponsorArgs = {
  name: v.string(),
  email: v.string(),
  avatarUrl: v.optional(v.string()),
}
export type CreateSponsorArgs = ObjectType<typeof createSponsorArgs>

export const updateSponsorArgs = {
  sponsorId: v.string(),
  name: v.optional(v.string()),
  email: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  active: v.optional(v.boolean()),
}
export type UpdateSponsorArgs = ObjectType<typeof updateSponsorArgs>

export const sponsorIdArgs = { sponsorId: v.string() }
export type SponsorIdArgs = ObjectType<typeof sponsorIdArgs>

export const createContactArgs = {
  sponsorId: v.string(),
  name: v.string(),
  email: v.string(),
  receivesCc: v.boolean(),
  portalAccess: v.boolean(),
  canBid: v.boolean(),
}
export type CreateContactArgs = ObjectType<typeof createContactArgs>

export const updateContactArgs = {
  contactId: v.string(),
  name: v.optional(v.string()),
  email: v.optional(v.string()),
  active: v.optional(v.boolean()),
  receivesCc: v.optional(v.boolean()),
  portalAccess: v.optional(v.boolean()),
  canBid: v.optional(v.boolean()),
}
export type UpdateContactArgs = ObjectType<typeof updateContactArgs>

export const contactIdArgs = { contactId: v.string() }
export type ContactIdArgs = ObjectType<typeof contactIdArgs>

export const auctionIdArgs = { auctionId: v.string() }
export type AuctionIdArgs = ObjectType<typeof auctionIdArgs>

export const createAuctionArgs = createAuctionFields
export type CreateAuctionArgs = ObjectType<typeof createAuctionArgs>

export const updateAuctionArgs = updateAuctionFields
export type UpdateAuctionArgs = ObjectType<typeof updateAuctionArgs>

export const competitionKeyArgs = { competitionKey: v.string() }
export type CompetitionKeyArgs = ObjectType<typeof competitionKeyArgs>

export const setCompetitionSponsorshipOverrideArgs = {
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
}
export type SetCompetitionSponsorshipOverrideArgs = ObjectType<
  typeof setCompetitionSponsorshipOverrideArgs
>
