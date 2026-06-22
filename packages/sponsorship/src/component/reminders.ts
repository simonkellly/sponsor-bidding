import { getFunctionName } from "convex/server"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx } from "./_generated/server"
import { isPendingScheduledFunction } from "./scheduledFunctions"

export const AUCTION_ACTIVE_REMINDER_LEAD_MS = 60 * 60_000

export function reminderScheduledFor(endsAt: number) {
  return endsAt - AUCTION_ACTIVE_REMINDER_LEAD_MS
}

async function cancel(ctx: MutationCtx, id?: Id<"_scheduled_functions">) {
  if (id === undefined) return
  try {
    await ctx.scheduler.cancel(id)
  } catch {
    // A completed or cancelled job needs no further cleanup.
  }
}

async function schedule(
  ctx: MutationCtx,
  reminderId: Id<"auctionReminders">,
  scheduledFor: number
) {
  const scheduledFunctionId = await ctx.scheduler.runAt(
    Math.max(scheduledFor, Date.now()),
    internal.lifecycle.remindSponsor,
    { reminderId, scheduledFor }
  )
  await ctx.db.patch("auctionReminders", reminderId, {
    scheduledFor,
    scheduledFunctionId,
    sent: false,
    sentAt: undefined,
  })
}

async function skip(ctx: MutationCtx, reminder: Doc<"auctionReminders">) {
  await cancel(ctx, reminder.scheduledFunctionId)
  await ctx.db.patch("auctionReminders", reminder._id, {
    sent: true,
    sentAt: undefined,
    scheduledFunctionId: undefined,
  })
}

export async function syncAuctionReminders(
  ctx: MutationCtx,
  auction: Doc<"auctions">,
  options: { preserveValidSchedules?: boolean } = {}
) {
  if (auction.state !== "active") return
  const scheduledFor = reminderScheduledFor(auction.endsAt)
  const [reminders, invites] = await Promise.all([
    ctx.db
      .query("auctionReminders")
      .withIndex("by_auction_id", (q) => q.eq("auctionId", auction._id))
      .take(1_000),
    ctx.db
      .query("auctionInvites")
      .withIndex("by_auction_id", (q) => q.eq("auctionId", auction._id))
      .take(1_000),
  ])
  const canonical = new Map<Id<"sponsors">, Doc<"auctionReminders">>()
  for (const reminder of reminders) {
    const existing = canonical.get(reminder.sponsorId)
    if (existing === undefined) canonical.set(reminder.sponsorId, reminder)
    else await skip(ctx, reminder)
  }
  for (const sponsorId of new Set(invites.map((invite) => invite.sponsorId))) {
    const existing = canonical.get(sponsorId)
    if (existing === undefined) {
      const reminderId = await ctx.db.insert("auctionReminders", {
        auctionId: auction._id,
        sponsorId,
        scheduledFor,
        sent: scheduledFor <= Date.now(),
      })
      if (scheduledFor > Date.now())
        await schedule(ctx, reminderId, scheduledFor)
      continue
    }
    if (existing.sent && existing.sentAt !== undefined) continue
    if (scheduledFor <= Date.now()) {
      await skip(ctx, existing)
      continue
    }
    if (
      existing.scheduledFor === scheduledFor &&
      options.preserveValidSchedules === true &&
      (await isPendingScheduledFunction(ctx, existing.scheduledFunctionId, {
        name: getFunctionName(internal.lifecycle.remindSponsor),
        scheduledTime: scheduledFor,
        args: { reminderId: existing._id, scheduledFor },
      }))
    ) {
      continue
    }
    await cancel(ctx, existing.scheduledFunctionId)
    await schedule(ctx, existing._id, scheduledFor)
  }
}
