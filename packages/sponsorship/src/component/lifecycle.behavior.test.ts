import { convexTest } from "convex-test"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { api, internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import schema from "./schema"
import {
  activateTestAuction,
  createTestAuction,
  createTestSponsor,
} from "./testSupport"

const modules = import.meta.glob("./**/*.ts")
const now = new Date("2027-01-01T12:00:00.000Z").getTime()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
})

afterEach(() => vi.useRealTimers())

describe("auction scheduling and reminders parity", () => {
  test("publishing future and current auctions enqueues the correct lifecycle mail", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ScheduledMail")
    const futureId = await createTestAuction(t, [sponsorId], {
      competitionKey: "FutureMail",
      startsAt: now + 60_000,
      endsAt: now + 3_600_000,
    })
    expect(
      await t.mutation(api.admin.auctions.publishAuction, {
        actorKey: "test:admin",
        auctionId: futureId,
      })
    ).toBe("scheduled")
    const currentId = await createTestAuction(t, [sponsorId], {
      competitionKey: "CurrentMail",
      startsAt: now - 60_000,
      endsAt: now + 3_600_000,
    })
    expect(
      await t.mutation(api.admin.auctions.publishAuction, {
        actorKey: "test:admin",
        auctionId: currentId,
      })
    ).toBe("active")
    const rows = await t.run((ctx) => ctx.db.query("emailDispatches").collect())
    expect(rows.map((row) => row.emailType).sort()).toEqual([
      "auction_scheduled",
      "auction_started",
    ])
  })

  test("reminder synchronization creates one row per invited sponsor", async () => {
    const t = convexTest(schema, modules)
    const firstId = await createTestSponsor(t, "ReminderOne")
    const secondId = await createTestSponsor(t, "ReminderTwo")
    const auctionId = await createTestAuction(t, [firstId, secondId], {
      competitionKey: "ReminderCreate",
      endsAt: now + 3 * 60 * 60_000,
    })
    await activateTestAuction(t, auctionId)
    await t.mutation(internal.lifecycle.scheduleReminders, {
      auctionId: auctionId as Id<"auctions">,
    })
    await t.mutation(internal.lifecycle.scheduleReminders, {
      auctionId: auctionId as Id<"auctions">,
    })
    const reminders = await t.run((ctx) =>
      ctx.db.query("auctionReminders").collect()
    )
    expect(reminders).toHaveLength(2)
    expect(new Set(reminders.map((row) => row.sponsorId))).toEqual(
      new Set([firstId, secondId])
    )
  })

  test("extending an auction reschedules a pending reminder", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ReminderExtend")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "ReminderExtendAuction",
      endsAt: now + 3 * 60 * 60_000,
    })
    await activateTestAuction(t, auctionId)
    const id = auctionId as Id<"auctions">
    await t.mutation(internal.lifecycle.scheduleReminders, { auctionId: id })
    const before = await t.run((ctx) =>
      ctx.db.query("auctionReminders").unique()
    )
    await t.run((ctx) =>
      ctx.db.patch("auctions", id, { endsAt: now + 4 * 60 * 60_000 })
    )
    await t.mutation(internal.lifecycle.scheduleReminders, { auctionId: id })
    const after = await t.run((ctx) =>
      ctx.db.query("auctionReminders").unique()
    )
    expect(after?._id).toBe(before?._id)
    expect(after?.scheduledFor).toBe(now + 3 * 60 * 60_000)
    expect(after?.scheduledFunctionId).not.toBe(before?.scheduledFunctionId)
  })

  test("repairSchedules restores orphaned closure and reminder jobs", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "RepairSchedules")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "RepairSchedulesAuction",
      endsAt: now + 3 * 60 * 60_000,
    })
    await activateTestAuction(t, auctionId)
    await t.mutation(api.lifecycle.repairSchedules, {})
    const detail = await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing auction")
      return await ctx.db.get("auctions", id)
    })
    expect(detail?.closureScheduledFunctionId).toBeDefined()
    expect(
      await t.run((ctx) => ctx.db.query("auctionReminders").unique())
    ).toMatchObject({ sponsorId, sent: false })
  })

  test("repairSchedules preserves already-valid scheduled jobs", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "RepairPreserve")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "RepairPreserveAuction",
      startsAt: now + 60_000,
      endsAt: now + 3 * 60 * 60_000,
    })
    await t.mutation(api.admin.auctions.publishAuction, {
      actorKey: "test:admin",
      auctionId,
    })
    const before = await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing auction")
      return (await ctx.db.get("auctions", id))?.activationScheduledFunctionId
    })
    await t.mutation(api.lifecycle.repairSchedules, {})
    const after = await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("auctions", auctionId)
      if (id === null) throw new Error("missing auction")
      return (await ctx.db.get("auctions", id))?.activationScheduledFunctionId
    })
    expect(after).toBe(before)
  })

  test("stale jobs cannot send after a reminder is rescheduled", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ReminderStale")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "ReminderStaleAuction",
      endsAt: now + 3 * 60 * 60_000,
    })
    await activateTestAuction(t, auctionId)
    const id = auctionId as Id<"auctions">
    await t.mutation(internal.lifecycle.scheduleReminders, { auctionId: id })
    const original = await t.run((ctx) =>
      ctx.db.query("auctionReminders").unique()
    )
    if (original === null) throw new Error("missing reminder")
    await t.run((ctx) =>
      ctx.db.patch("auctions", id, { endsAt: now + 4 * 60 * 60_000 })
    )
    await t.mutation(internal.lifecycle.scheduleReminders, { auctionId: id })
    vi.setSystemTime(original.scheduledFor)
    await t.mutation(internal.lifecycle.remindSponsor, {
      reminderId: original._id,
      scheduledFor: original.scheduledFor,
    })
    expect(
      await t.run(async (ctx) =>
        (await ctx.db.query("emailDispatches").collect()).filter(
          (row) => row.emailType === "auction_active_reminder"
        )
      )
    ).toEqual([])
  })

  test("due reminders send once and mark the row sent", async () => {
    const t = convexTest(schema, modules)
    const sponsorId = await createTestSponsor(t, "ReminderDue")
    const auctionId = await createTestAuction(t, [sponsorId], {
      competitionKey: "ReminderDueAuction",
      endsAt: now + 3 * 60 * 60_000,
    })
    await activateTestAuction(t, auctionId)
    const id = auctionId as Id<"auctions">
    await t.mutation(internal.lifecycle.scheduleReminders, { auctionId: id })
    const reminder = await t.run((ctx) =>
      ctx.db.query("auctionReminders").unique()
    )
    if (reminder === null) throw new Error("missing reminder")
    vi.setSystemTime(reminder.scheduledFor)
    await t.mutation(internal.lifecycle.remindSponsor, {
      reminderId: reminder._id,
      scheduledFor: reminder.scheduledFor,
    })
    await t.mutation(internal.lifecycle.remindSponsor, {
      reminderId: reminder._id,
      scheduledFor: reminder.scheduledFor,
    })
    const refreshed = await t.run((ctx) =>
      ctx.db.get("auctionReminders", reminder._id)
    )
    expect(refreshed).toMatchObject({
      sent: true,
      sentAt: reminder.scheduledFor,
    })
    const sent = await t.run(async (ctx) =>
      (await ctx.db.query("emailDispatches").collect()).filter(
        (row) => row.emailType === "auction_active_reminder"
      )
    )
    expect(sent).toHaveLength(1)
    expect(sent[0]?.context).toMatchObject({
      sponsorHasBid: false,
      antiSnipingEnabled: true,
    })
  })

  test("short auctions, closed auctions, inactive sponsors, and submitted sealed bids skip reminders", async () => {
    const cases = ["short", "closed", "inactive", "sealed-bid"] as const
    for (const scenario of cases) {
      const t = convexTest(schema, modules)
      const sponsorId = await createTestSponsor(t, `Skip-${scenario}`)
      const auctionId = await createTestAuction(t, [sponsorId], {
        competitionKey: `Skip-${scenario}`,
        framework: scenario === "sealed-bid" ? "first_sealed" : "ebay_proxy",
        endsAt:
          scenario === "short" ? now + 30 * 60_000 : now + 2 * 60 * 60_000,
      })
      await activateTestAuction(t, auctionId)
      const id = auctionId as Id<"auctions">
      if (scenario === "closed") {
        await t.run((ctx) => ctx.db.patch("auctions", id, { state: "closed" }))
      }
      if (scenario === "inactive") {
        await t.mutation(api.admin.sponsors.updateSponsor, {
          actorKey: "test:admin",
          sponsorId,
          active: false,
        })
      }
      if (scenario === "sealed-bid") {
        await t.mutation(api.portal.placeBidForAuthUser, {
          authUserId: `auth-Skip-${scenario}`,
          auctionId,
          amountCents: 2_000,
        })
      }
      if (scenario !== "closed") {
        await t.mutation(internal.lifecycle.scheduleReminders, {
          auctionId: id,
        })
      }
      const reminder = await t.run((ctx) =>
        ctx.db.query("auctionReminders").first()
      )
      if (reminder !== null && !reminder.sent) {
        vi.setSystemTime(reminder.scheduledFor)
        await t.mutation(internal.lifecycle.remindSponsor, {
          reminderId: reminder._id,
          scheduledFor: reminder.scheduledFor,
        })
      }
      const emails = await t.run(async (ctx) =>
        (await ctx.db.query("emailDispatches").collect()).filter(
          (row) => row.emailType === "auction_active_reminder"
        )
      )
      expect(emails, scenario).toEqual([])
    }
  })
})
