import type { SponsorshipAdminAuction } from "../../api/admin"
import type { SponsorshipAuctionFramework } from "../../domain/auction-framework"

export interface AuctionEditDraft {
  readonly framework: SponsorshipAuctionFramework
  readonly currency: string
  readonly price: string
  readonly startsAt: string
  readonly endsAt: string
  readonly invitedSponsorIds: readonly string[]
}

export type AuctionEditSource = Pick<
  SponsorshipAdminAuction,
  | "framework"
  | "currency"
  | "startPriceCents"
  | "startsAt"
  | "endsAt"
  | "invitedSponsorIds"
>

export function toLocalDateTimeInput(timestamp: number): string {
  const date = new Date(timestamp)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function isAuctionEditDraftDirty(
  draft: AuctionEditDraft,
  auction: AuctionEditSource
): boolean {
  const originalSponsorIds = new Set(auction.invitedSponsorIds)
  return (
    draft.framework !== auction.framework ||
    draft.currency !== auction.currency ||
    draft.price !== String(auction.startPriceCents / 100) ||
    draft.startsAt !== toLocalDateTimeInput(auction.startsAt) ||
    draft.endsAt !== toLocalDateTimeInput(auction.endsAt) ||
    draft.invitedSponsorIds.length !== auction.invitedSponsorIds.length ||
    draft.invitedSponsorIds.some((id) => !originalSponsorIds.has(id))
  )
}
