import { resolveAuctionOutcomeFromSponsorStates } from "../domain/auction-state"
import { loadSponsorBidStates } from "./bidState"
import type { Id } from "./_generated/dataModel"
import type { MutationCtx } from "./_generated/server"
import { enqueueAuctionOutcomeEmails } from "./emailOutbox"

export interface AuctionCloseResult {
  winnerSponsorId?: string
  settlementAmountCents?: number
}

export async function closeActiveAuction(
  ctx: MutationCtx,
  auctionId: Id<"auctions">,
  actorKey: string
): Promise<AuctionCloseResult> {
  const auction = await ctx.db.get("auctions", auctionId)
  if (auction?.state !== "active") return {}
  const outcome = resolveAuctionOutcomeFromSponsorStates({
    auction,
    states: await loadSponsorBidStates(ctx, auctionId),
  })
  const reminders = await ctx.db
    .query("auctionReminders")
    .withIndex("by_auction_id", (q) => q.eq("auctionId", auctionId))
    .take(1_000)
  for (const reminder of reminders) {
    if (!reminder.sent && reminder.scheduledFunctionId !== undefined) {
      await ctx.scheduler.cancel(reminder.scheduledFunctionId)
      await ctx.db.patch("auctionReminders", reminder._id, {
        scheduledFunctionId: undefined,
      })
    }
  }
  const now = Date.now()
  if (outcome.kind === "no_winner") {
    await ctx.db.patch("auctions", auctionId, {
      state: "closed",
      updatedByKey: actorKey,
      updatedAt: now,
    })
    const closedAuction = await ctx.db.get("auctions", auctionId)
    if (closedAuction !== null) {
      await enqueueAuctionOutcomeEmails(ctx, closedAuction)
    }
    return {}
  }
  await ctx.db.patch("auctions", auctionId, {
    state: "closed",
    winnerSponsorId: outcome.winnerSponsorId,
    winningBidId: outcome.winningBidId,
    settlementAmountCents: outcome.settlementAmountCents,
    updatedByKey: actorKey,
    updatedAt: now,
  })
  const closedAuction = await ctx.db.get("auctions", auctionId)
  if (closedAuction !== null) {
    await enqueueAuctionOutcomeEmails(ctx, closedAuction)
  }
  return {
    winnerSponsorId: String(outcome.winnerSponsorId),
    settlementAmountCents: outcome.settlementAmountCents,
  }
}
