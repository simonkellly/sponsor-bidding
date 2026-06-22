import { authTables } from "@convex-dev/auth/server"
import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

const competitionSummary = v.object({
  name: v.string(),
  address: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  competitorLimit: v.optional(v.number()),
  eventIds: v.array(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
})

export default defineSchema({
  ...authTables,
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    wcaUserId: v.optional(v.number()),
  }).index("by_wca_user_id", ["wcaUserId"]),
  administrators: defineTable({
    wcaUserId: v.number(),
    userId: v.optional(v.id("users")),
    name: v.optional(v.string()),
    active: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_wca_user_id", ["wcaUserId"])
    .index("by_user_id", ["userId"]),
  competitions: defineTable({
    key: v.string(),
    source: v.union(v.literal("manual"), v.literal("wca")),
    wcaCompetitionId: v.optional(v.string()),
    summary: competitionSummary,
    lastSyncedAt: v.optional(v.number()),
    lastSyncError: v.optional(v.string()),
    createdBy: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_wca_competition_id", ["wcaCompetitionId"]),
})
