import {
  nextSponsorBidState,
  type SponsorBidState,
} from "../domain/auction-state"
import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"

type ReadCtx = QueryCtx | MutationCtx

export type ComponentSponsorBidState = SponsorBidState<
  Id<"sponsors">,
  Id<"bidIntents">
>

// The number of rows per auction is bounded by the count of distinct sponsors
// that have bid (only invited sponsors may bid), so this is intentionally far
// above any realistic invited-sponsor count rather than an arbitrary cap on
// bid *history*.
const SPONSOR_BID_STATE_SCAN_LIMIT = 10_000

function rowToState(row: Doc<"auctionSponsorBids">): ComponentSponsorBidState {
  return {
    sponsorId: row.sponsorId,
    latestIntentId: row.latestIntentId,
    latestAmountCents: row.latestAmountCents,
    latestCreatedAt: row.latestCreatedAt,
    latestCreationOrder: row.latestCreationOrder,
    maxAmountCents: row.maxAmountCents,
    firstMaxSetAt: row.firstMaxSetAt,
    firstMaxSetOrder: row.firstMaxSetOrder,
  }
}

/** Canonical bid standings for every sponsor that has bid in the auction. */
export async function loadSponsorBidStates(
  ctx: ReadCtx,
  auctionId: Id<"auctions">
): Promise<ComponentSponsorBidState[]> {
  const rows = await ctx.db
    .query("auctionSponsorBids")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
    .take(SPONSOR_BID_STATE_SCAN_LIMIT)
  return rows.map(rowToState)
}

async function sponsorBidStateRow(
  ctx: ReadCtx,
  auctionId: Id<"auctions">,
  sponsorId: Id<"sponsors">
) {
  return await ctx.db
    .query("auctionSponsorBids")
    .withIndex("by_auction_id_and_sponsor_id", (q) =>
      q.eq("auctionId", auctionId).eq("sponsorId", sponsorId)
    )
    .unique()
}

/**
 * Whether the sponsor currently has a valid bid in the auction. A canonical
 * standing exists iff the sponsor has at least one valid intent, so this is the
 * bounded equivalent of scanning their bid history.
 */
export async function sponsorHasValidBid(
  ctx: ReadCtx,
  auctionId: Id<"auctions">,
  sponsorId: Id<"sponsors">
): Promise<boolean> {
  return (await sponsorBidStateRow(ctx, auctionId, sponsorId)) !== null
}

/**
 * Fold a newly-inserted intent into the sponsor's canonical standing and
 * return the resulting state so callers can resolve the auction without an
 * extra read. `intent` must be the freshly-inserted `bidIntents` document so
 * its `_creationTime` orders ties deterministically.
 */
export async function recordSponsorBid(
  ctx: MutationCtx,
  auctionId: Id<"auctions">,
  intent: Doc<"bidIntents">
): Promise<ComponentSponsorBidState> {
  const existing = await sponsorBidStateRow(ctx, auctionId, intent.sponsorId)
  const next = nextSponsorBidState(
    existing === null ? undefined : rowToState(existing),
    {
      intentId: intent._id,
      sponsorId: intent.sponsorId,
      amountCents: intent.amountCents,
      maxAmountCents: intent.maxAmountCents,
      createdAt: intent.createdAt,
      creationOrder: intent._creationTime,
    }
  )
  const fields = {
    latestIntentId: next.latestIntentId,
    latestAmountCents: next.latestAmountCents,
    latestCreatedAt: next.latestCreatedAt,
    latestCreationOrder: next.latestCreationOrder,
    maxAmountCents: next.maxAmountCents,
    firstMaxSetAt: next.firstMaxSetAt,
    firstMaxSetOrder: next.firstMaxSetOrder,
    updatedAt: intent.createdAt,
  }
  if (existing === null) {
    await ctx.db.insert("auctionSponsorBids", {
      auctionId,
      sponsorId: intent.sponsorId,
      ...fields,
    })
  } else {
    await ctx.db.patch("auctionSponsorBids", existing._id, fields)
  }
  return next
}

/** Drop a sponsor's canonical standing (e.g. when their bids are invalidated). */
export async function removeSponsorBidState(
  ctx: MutationCtx,
  auctionId: Id<"auctions">,
  sponsorId: Id<"sponsors">
): Promise<void> {
  const existing = await sponsorBidStateRow(ctx, auctionId, sponsorId)
  if (existing !== null) {
    await ctx.db.delete("auctionSponsorBids", existing._id)
  }
}

/** Every auction the sponsor currently holds a canonical standing in. */
export async function sponsorBidStateRowsForSponsor(
  ctx: MutationCtx,
  sponsorId: Id<"sponsors">
): Promise<Doc<"auctionSponsorBids">[]> {
  return await ctx.db
    .query("auctionSponsorBids")
    .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsorId))
    .take(SPONSOR_BID_STATE_SCAN_LIMIT)
}
