import { internal } from "./_generated/api"
import {
  internalMutation,
  mutation,
  type MutationCtx,
} from "./_generated/server"
import type { Doc } from "./_generated/dataModel"
import { closeActiveAuction } from "./auctionPersistence"
import { sponsorHasValidBid } from "./bidState"
import { enqueueAuctionEmail, enqueueAuctionInviteEmails } from "./emailOutbox"
import { shouldSkipAuctionActiveReminder } from "../domain/sponsor-bid-status"
import { v } from "convex/values"
import { syncAuctionReminders } from "./reminders"
import { getFunctionName } from "convex/server"
import { isPendingScheduledFunction } from "./scheduledFunctions"

async function scheduleAuctionReminders(
  ctx: MutationCtx,
  auction: Doc<"auctions">
) {
  await syncAuctionReminders(ctx, auction)
}

export const activate = internalMutation({
  args: { auctionId: v.id("auctions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auction = await ctx.db.get("auctions", args.auctionId)
    if (auction?.state !== "scheduled") return null
    const closureScheduledFunctionId = await ctx.scheduler.runAt(
      Math.max(auction.endsAt, Date.now()),
      internal.lifecycle.close,
      { auctionId: auction._id }
    )
    await ctx.db.patch("auctions", auction._id, {
      state: "active",
      closureScheduledFunctionId,
      updatedByKey: "system:scheduled-start",
      updatedAt: Date.now(),
    })
    const activeAuction = await ctx.db.get("auctions", auction._id)
    if (activeAuction !== null) {
      await enqueueAuctionInviteEmails(ctx, activeAuction, "auction_started")
      await scheduleAuctionReminders(ctx, activeAuction)
    }
    return null
  },
})

export const scheduleReminders = internalMutation({
  args: { auctionId: v.id("auctions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auction = await ctx.db.get("auctions", args.auctionId)
    if (auction?.state === "active") {
      await scheduleAuctionReminders(ctx, auction)
    }
    return null
  },
})

export const remindSponsor = internalMutation({
  args: {
    reminderId: v.id("auctionReminders"),
    scheduledFor: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get("auctionReminders", args.reminderId)
    if (
      reminder === null ||
      reminder.sent ||
      reminder.scheduledFor !== args.scheduledFor ||
      reminder.scheduledFor > Date.now()
    ) {
      return null
    }
    const [auction, sponsor] = await Promise.all([
      ctx.db.get("auctions", reminder.auctionId),
      ctx.db.get("sponsors", reminder.sponsorId),
    ])
    if (
      auction?.state !== "active" ||
      sponsor?.active !== true ||
      Date.now() >= auction.endsAt
    ) {
      await ctx.db.patch("auctionReminders", reminder._id, {
        sent: true,
        scheduledFunctionId: undefined,
      })
      return null
    }
    const hasSponsorValidBid = await sponsorHasValidBid(
      ctx,
      reminder.auctionId,
      reminder.sponsorId
    )
    if (
      !shouldSkipAuctionActiveReminder({
        auction,
        sponsorId: reminder.sponsorId,
        hasSponsorValidBid,
      })
    ) {
      await enqueueAuctionEmail(ctx, {
        auction,
        sponsorId: reminder.sponsorId,
        emailType: "auction_active_reminder",
        sponsorHasBid: hasSponsorValidBid,
      })
    }
    await ctx.db.patch("auctionReminders", reminder._id, {
      sent: true,
      sentAt: Date.now(),
      scheduledFunctionId: undefined,
    })
    return null
  },
})

export const close = internalMutation({
  args: { auctionId: v.id("auctions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await closeActiveAuction(ctx, args.auctionId, "system:scheduled-close")
    return null
  },
})

export const repairSchedules = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const scheduledAuctions = ctx.db
      .query("auctions")
      .withIndex("by_state_and_starts_at", (q) => q.eq("state", "scheduled"))
    for await (const auction of scheduledAuctions) {
      const expected = {
        name: getFunctionName(internal.lifecycle.activate),
        scheduledTime: auction.startsAt,
        args: { auctionId: auction._id },
      }
      if (
        !(await isPendingScheduledFunction(
          ctx,
          auction.activationScheduledFunctionId,
          expected
        ))
      ) {
        if (auction.activationScheduledFunctionId !== undefined) {
          try {
            await ctx.scheduler.cancel(auction.activationScheduledFunctionId)
          } catch {
            // The stale job is already terminal.
          }
        }
        const activationScheduledFunctionId = await ctx.scheduler.runAt(
          Math.max(auction.startsAt, Date.now()),
          internal.lifecycle.activate,
          { auctionId: auction._id }
        )
        await ctx.db.patch("auctions", auction._id, {
          activationScheduledFunctionId,
        })
      }
    }

    const activeAuctions = ctx.db
      .query("auctions")
      .withIndex("by_state_and_ends_at", (q) => q.eq("state", "active"))
    for await (const auction of activeAuctions) {
      const expected = {
        name: getFunctionName(internal.lifecycle.close),
        scheduledTime: auction.endsAt,
        args: { auctionId: auction._id },
      }
      if (
        !(await isPendingScheduledFunction(
          ctx,
          auction.closureScheduledFunctionId,
          expected
        ))
      ) {
        if (auction.closureScheduledFunctionId !== undefined) {
          try {
            await ctx.scheduler.cancel(auction.closureScheduledFunctionId)
          } catch {
            // The stale job is already terminal.
          }
        }
        const closureScheduledFunctionId = await ctx.scheduler.runAt(
          Math.max(auction.endsAt, Date.now()),
          internal.lifecycle.close,
          { auctionId: auction._id }
        )
        await ctx.db.patch("auctions", auction._id, {
          closureScheduledFunctionId,
        })
      }
      await syncAuctionReminders(ctx, auction, {
        preserveValidSchedules: true,
      })
    }
    return null
  },
})
