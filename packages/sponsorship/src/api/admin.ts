import { makeFunctionReference } from "convex/server"
import type { Infer } from "convex/values"
import type {
  auctionAdminView,
  auctionDetailAdminView,
  competitionSponsorshipStatusView,
  contactAdminView,
  sponsorAdminView,
} from "../component/validators"
import type {
  AuctionIdArgs,
  CompetitionKeyArgs,
  ContactIdArgs,
  CreateAuctionArgs,
  CreateContactArgs,
  CreateSponsorArgs,
  SetCompetitionSponsorshipOverrideArgs,
  SponsorIdArgs,
  UpdateAuctionArgs,
  UpdateContactArgs,
  UpdateSponsorArgs,
} from "./admin-args"
import type { sponsorshipAdminCompetitionOptionValidator } from "./validators"

// Derived from the component's response validators so the admin contract types
// stay in lockstep with what the backend actually returns. Argument shapes come
// from `./admin-args`, the same records the host factory registers, so the
// frontend references and the runtime validators share one source of truth.
export type SponsorshipAdminSponsor = Infer<typeof sponsorAdminView>
export type SponsorshipAdminContact = Infer<typeof contactAdminView>
export type SponsorshipAdminAuction = Infer<typeof auctionAdminView>
export type SponsorshipAdminAuctionDetail = Infer<typeof auctionDetailAdminView>
export type CompetitionSponsorshipStatus = Infer<
  typeof competitionSponsorshipStatusView
>

export type SponsorshipAdminCompetitionOption = Infer<
  typeof sponsorshipAdminCompetitionOptionValidator
>

export const sponsorshipAdminApi = {
  listSponsors: makeFunctionReference<
    "query",
    Record<string, never>,
    SponsorshipAdminSponsor[]
  >("sponsorship/admin:listSponsors"),
  createSponsor: makeFunctionReference<"mutation", CreateSponsorArgs, string>(
    "sponsorship/admin:createSponsor"
  ),
  updateSponsor: makeFunctionReference<"mutation", UpdateSponsorArgs, null>(
    "sponsorship/admin:updateSponsor"
  ),
  sendAccessEmail: makeFunctionReference<
    "mutation",
    SponsorIdArgs,
    { sentTo: string }
  >("sponsorship/admin:sendAccessEmail"),
  revokeSessions: makeFunctionReference<"mutation", SponsorIdArgs, null>(
    "sponsorship/admin:revokeSessions"
  ),
  listContacts: makeFunctionReference<
    "query",
    SponsorIdArgs,
    SponsorshipAdminContact[]
  >("sponsorship/admin:listContacts"),
  createContact: makeFunctionReference<"mutation", CreateContactArgs, string>(
    "sponsorship/admin:createContact"
  ),
  updateContact: makeFunctionReference<"mutation", UpdateContactArgs, null>(
    "sponsorship/admin:updateContact"
  ),
  setPrimaryContact: makeFunctionReference<"mutation", ContactIdArgs, null>(
    "sponsorship/admin:setPrimaryContact"
  ),
  sendContactAccessEmail: makeFunctionReference<
    "mutation",
    ContactIdArgs,
    { sentTo: string }
  >("sponsorship/admin:sendContactAccessEmail"),
  revokeContactSessions: makeFunctionReference<"mutation", ContactIdArgs, null>(
    "sponsorship/admin:revokeContactSessions"
  ),
  listAuctions: makeFunctionReference<
    "query",
    Record<string, never>,
    SponsorshipAdminAuction[]
  >("sponsorship/admin:listAuctions"),
  getAuction: makeFunctionReference<
    "query",
    AuctionIdArgs,
    SponsorshipAdminAuctionDetail | null
  >("sponsorship/admin:getAuction"),
  createAuction: makeFunctionReference<"mutation", CreateAuctionArgs, string>(
    "sponsorship/admin:createAuction"
  ),
  updateAuction: makeFunctionReference<"mutation", UpdateAuctionArgs, null>(
    "sponsorship/admin:updateAuction"
  ),
  publishAuction: makeFunctionReference<
    "mutation",
    AuctionIdArgs,
    "scheduled" | "active"
  >("sponsorship/admin:publishAuction"),
  removeAuction: makeFunctionReference<"mutation", AuctionIdArgs, null>(
    "sponsorship/admin:removeAuction"
  ),
  closeAuction: makeFunctionReference<
    "mutation",
    AuctionIdArgs,
    { winnerSponsorId?: string; settlementAmountCents?: number }
  >("sponsorship/admin:closeAuction"),
  getCompetitionSponsorshipStatus: makeFunctionReference<
    "query",
    CompetitionKeyArgs,
    CompetitionSponsorshipStatus
  >("sponsorship/admin:getCompetitionSponsorshipStatus"),
  getCompetitionSponsorshipStatuses: makeFunctionReference<
    "query",
    { competitionKeys: string[] },
    CompetitionSponsorshipStatus[]
  >("sponsorship/admin:getCompetitionSponsorshipStatuses"),
  setCompetitionSponsorshipOverride: makeFunctionReference<
    "mutation",
    SetCompetitionSponsorshipOverrideArgs,
    null
  >("sponsorship/admin:setCompetitionSponsorshipOverride"),
} as const
