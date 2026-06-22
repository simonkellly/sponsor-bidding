import { ConvexError, v } from "convex/values"
import {
  action,
  env,
  internalMutation,
  mutation,
  query,
} from "./_generated/server"
import { internal } from "./_generated/api"
import { requireAdmin } from "./admins"
import { z } from "zod"
import {
  fetchWcaCompetitionSummary,
  listMyWcaCompetitions as fetchMyWcaCompetitions,
  searchWcaCompetitions as fetchWcaCompetitionSearch,
} from "@si/sponsorship/wca"
import { sanitizeText } from "@si/sponsorship/domain/text"

const summaryValidator = v.object({
  name: v.string(),
  address: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  competitorLimit: v.optional(v.number()),
  eventIds: v.array(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
})

const competitionView = v.object({
  id: v.string(),
  key: v.string(),
  source: v.union(v.literal("manual"), v.literal("wca")),
  wcaCompetitionId: v.optional(v.string()),
  summary: summaryValidator,
  lastSyncedAt: v.optional(v.number()),
  lastSyncError: v.optional(v.string()),
})

const wcaCompetitionOption = v.object({
  id: v.string(),
  name: v.string(),
  city: v.string(),
  countryIso2: v.string(),
  startDate: v.string(),
  endDate: v.string(),
})

export const list = query({
  args: {},
  returns: v.array(competitionView),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return (await ctx.db.query("competitions").take(1_000)).map((row) => ({
      id: String(row._id),
      key: row.key,
      source: row.source,
      wcaCompetitionId: row.wcaCompetitionId,
      summary: row.summary,
      lastSyncedAt: row.lastSyncedAt,
      lastSyncError: row.lastSyncError,
    }))
  },
})

export const createManual = mutation({
  args: { key: v.string(), summary: summaryValidator },
  returns: v.string(),
  handler: async (ctx, args) => {
    const { userId } = await requireAdmin(ctx)
    const key = sanitizeText(args.key)
    if (!key)
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Competition key is required.",
      })
    const name = sanitizeText(args.summary.name)
    if (name.length === 0) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Competition name is required.",
      })
    }
    const startsAt = Date.parse(args.summary.startDate)
    const endsAt = Date.parse(args.summary.endDate)
    if (
      !Number.isFinite(startsAt) ||
      !Number.isFinite(endsAt) ||
      endsAt < startsAt
    ) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Competition dates are invalid.",
      })
    }
    const duplicate = await ctx.db
      .query("competitions")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique()
    if (duplicate !== null)
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Competition key already exists.",
      })
    return String(
      await ctx.db.insert("competitions", {
        key,
        source: "manual",
        summary: {
          ...args.summary,
          name,
          address: sanitizeText(args.summary.address),
          eventIds: args.summary.eventIds.map(sanitizeText).filter(Boolean),
        },
        createdBy: userId,
        updatedAt: Date.now(),
      })
    )
  },
})

function requiredServiceEnv(name: string, value: string) {
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new Error(`Missing ${name}.`)
  }
  return trimmed
}

function wcaBaseUrl() {
  const configured = env.WCA_BASE_URL?.trim()
  return configured === undefined || configured.length === 0
    ? "https://www.worldcubeassociation.org"
    : configured.replace(/\/$/, "")
}

async function serviceAccessToken() {
  const configured = env.SERVICE_WCA_ACCESS_TOKEN?.trim()
  if (configured !== undefined && configured.length > 0) return configured
  const response = await fetch(`${wcaBaseUrl()}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: requiredServiceEnv("SERVICE_WCA_ID", env.SERVICE_WCA_ID),
      client_secret: requiredServiceEnv(
        "SERVICE_WCA_SECRET",
        env.SERVICE_WCA_SECRET
      ),
      refresh_token: requiredServiceEnv(
        "SERVICE_WCA_REFRESH_TOKEN",
        env.SERVICE_WCA_REFRESH_TOKEN
      ),
    }),
  })
  if (!response.ok) throw new Error("WCA service account refresh failed.")
  const result = z
    .object({ access_token: z.string() })
    .safeParse(await response.json())
  if (!result.success)
    throw new Error("WCA returned an invalid token response.")
  return result.data.access_token
}

export const listMyWcaCompetitions = action({
  args: {},
  returns: v.array(wcaCompetitionOption),
  handler: async (ctx) => {
    await ctx.runQuery(internal.admins.assertAdmin, {})
    return await fetchMyWcaCompetitions({
      baseUrl: wcaBaseUrl(),
      accessToken: await serviceAccessToken(),
    })
  },
})

export const searchWcaCompetitions = action({
  args: { query: v.string() },
  returns: v.array(wcaCompetitionOption),
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.admins.assertAdmin, {})
    return await fetchWcaCompetitionSearch({
      baseUrl: wcaBaseUrl(),
      query: args.query,
    })
  },
})

export const createWca = action({
  args: { wcaCompetitionId: v.string() },
  returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    await ctx.runQuery(internal.admins.assertAdmin, {})
    const id = args.wcaCompetitionId.trim()
    if (id.length === 0) throw new Error("WCA competition ID is required.")
    const summary = await fetchWcaCompetitionSummary({
      baseUrl: wcaBaseUrl(),
      competitionId: id,
    })
    return await ctx.runMutation(internal.competitions.storeWca, {
      wcaCompetitionId: id,
      summary,
    })
  },
})

export const refreshWca = action({
  args: { competitionId: v.string(), wcaCompetitionId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.admins.assertAdmin, {})
    try {
      const summary = await fetchWcaCompetitionSummary({
        baseUrl: wcaBaseUrl(),
        competitionId: args.wcaCompetitionId,
      })
      await ctx.runMutation(internal.competitions.applyWcaRefresh, {
        competitionId: args.competitionId,
        wcaCompetitionId: args.wcaCompetitionId,
        summary,
      })
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "WCA refresh failed."
      await ctx.runMutation(internal.competitions.markWcaRefreshError, {
        competitionId: args.competitionId,
        message,
      })
      throw new Error(message)
    }
    return null
  },
})

export const applyWcaRefresh = internalMutation({
  args: {
    competitionId: v.string(),
    wcaCompetitionId: v.string(),
    summary: summaryValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const id = ctx.db.normalizeId("competitions", args.competitionId)
    if (id === null) return null
    const competition = await ctx.db.get("competitions", id)
    if (
      competition?.source !== "wca" ||
      competition.wcaCompetitionId !== args.wcaCompetitionId
    ) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "WCA competition link does not match.",
      })
    }
    await ctx.db.patch("competitions", id, {
      summary: args.summary,
      lastSyncedAt: Date.now(),
      lastSyncError: undefined,
      updatedAt: Date.now(),
    })
    return null
  },
})

export const markWcaRefreshError = internalMutation({
  args: { competitionId: v.string(), message: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const id = ctx.db.normalizeId("competitions", args.competitionId)
    if (id === null) return null
    await ctx.db.patch("competitions", id, {
      lastSyncError: args.message.slice(0, 1_000),
      updatedAt: Date.now(),
    })
    return null
  },
})

export const storeWca = internalMutation({
  args: { wcaCompetitionId: v.string(), summary: summaryValidator },
  returns: v.string(),
  handler: async (ctx, args) => {
    const { userId } = await requireAdmin(ctx)
    const duplicate = await ctx.db
      .query("competitions")
      .withIndex("by_wca_competition_id", (q) =>
        q.eq("wcaCompetitionId", args.wcaCompetitionId)
      )
      .unique()
    if (duplicate !== null) {
      await ctx.db.patch("competitions", duplicate._id, {
        summary: args.summary,
        lastSyncedAt: Date.now(),
        lastSyncError: undefined,
        updatedAt: Date.now(),
      })
      return String(duplicate._id)
    }
    return String(
      await ctx.db.insert("competitions", {
        key: args.wcaCompetitionId,
        source: "wca",
        wcaCompetitionId: args.wcaCompetitionId,
        summary: args.summary,
        lastSyncedAt: Date.now(),
        createdBy: userId,
        updatedAt: Date.now(),
      })
    )
  },
})
