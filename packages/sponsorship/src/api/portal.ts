import { makeFunctionReference } from "convex/server"
import type { Infer } from "convex/values"
import type {
  competitionSummarySourceValidator,
  competitionSummaryValidator,
  sponsorAuctionDetailValidator,
  sponsorAuctionListItemValidator,
  sponsorBidEventValidator,
  sponsorBidMutationResultValidator,
  sponsorProfileValidator,
  sponsorSponsorshipListItemValidator,
} from "./validators"

// The Convex validators are the single source of truth for the portal contract.
// These TypeScript types are derived from them so the runtime boundary and the
// compile-time shape can never drift.
export type SponsorshipCompetitionSummarySource = Infer<
  typeof competitionSummarySourceValidator
>
export type SponsorshipCompetitionSummary = Infer<
  typeof competitionSummaryValidator
>
export type SponsorAuctionListItem = Infer<
  typeof sponsorAuctionListItemValidator
>
export type SponsorBidEvent = Infer<typeof sponsorBidEventValidator>
export type SponsorAuctionDetail = Infer<typeof sponsorAuctionDetailValidator>
export type SponsorProfile = Infer<typeof sponsorProfileValidator>
export type SponsorSponsorshipListItem = Infer<
  typeof sponsorSponsorshipListItemValidator
>
export type SponsorBidMutationResult = Infer<
  typeof sponsorBidMutationResultValidator
>

export const sponsorPortalApi = {
  auth: {
    me: makeFunctionReference<
      "query",
      { sessionToken: string },
      SponsorProfile | null
    >("sponsorship/auth:me"),
    updateDisplayName: makeFunctionReference<
      "mutation",
      { sessionToken: string; displayName: string },
      { name: string }
    >("sponsorship/auth:updateDisplayName"),
  },
  portal: {
    listAuctions: makeFunctionReference<
      "query",
      { sessionToken: string },
      SponsorAuctionListItem[]
    >("sponsorship/portal:listAuctions"),
    getAuction: makeFunctionReference<
      "query",
      { sessionToken: string; auctionId: string },
      SponsorAuctionDetail | null
    >("sponsorship/portal:getAuction"),
    placeBid: makeFunctionReference<
      "mutation",
      { sessionToken: string; auctionId: string; amountCents: number },
      SponsorBidMutationResult
    >("sponsorship/portal:placeBid"),
    setMaxBid: makeFunctionReference<
      "mutation",
      { sessionToken: string; auctionId: string; maxAmountCents: number },
      SponsorBidMutationResult
    >("sponsorship/portal:setMaxBid"),
    listMySponsorships: makeFunctionReference<
      "query",
      { sessionToken: string },
      SponsorSponsorshipListItem[]
    >("sponsorship/portal:listMySponsorships"),
  },
} as const
