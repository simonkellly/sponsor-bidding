import { getAuthUserId } from "@convex-dev/auth/server"
import { ConvexError, v } from "convex/values"
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
  env,
} from "./_generated/server"
import { buildWcaAuthorizeUrl } from "./wca"
import { normalizeOptionalText } from "@si/sponsorship/domain/text"
import type { Id } from "./_generated/dataModel"

async function adminForUser(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  return await ctx.db
    .query("administrators")
    .withIndex("by_user_id", (q) => q.eq("userId", userId))
    .unique()
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx)
  if (userId === null)
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "Sign in required.",
    })
  const admin = await adminForUser(ctx, userId)
  if (admin?.active !== true)
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Administrator access is disabled.",
    })
  return { userId, admin }
}

export const assertAdmin = internalQuery({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return null
  },
})

export const signInWithWca = internalMutation({
  args: {
    wcaUserId: v.number(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  },
  returns: v.union(v.object({ userId: v.id("users") }), v.null()),
  handler: async (ctx, args) => {
    const name = normalizeOptionalText(args.name)
    const email = normalizeOptionalText(args.email)
    const avatarUrl = normalizeOptionalText(args.avatarUrl)
    let admin = await ctx.db
      .query("administrators")
      .withIndex("by_wca_user_id", (q) => q.eq("wcaUserId", args.wcaUserId))
      .unique()
    const bootstrapId = Number(env.BOOTSTRAP_WCA_USER_ID)
    if (
      admin === null &&
      Number.isFinite(bootstrapId) &&
      bootstrapId === args.wcaUserId
    ) {
      const id = await ctx.db.insert("administrators", {
        wcaUserId: args.wcaUserId,
        name,
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      admin = await ctx.db.get("administrators", id)
    }
    if (admin?.active !== true) return null
    let user = await ctx.db
      .query("users")
      .withIndex("by_wca_user_id", (q) => q.eq("wcaUserId", args.wcaUserId))
      .unique()
    const userId =
      user === null
        ? await ctx.db.insert("users", {
            wcaUserId: args.wcaUserId,
            name,
            email,
            image: avatarUrl,
          })
        : user._id
    if (user !== null)
      await ctx.db.patch("users", userId, {
        name: name ?? user.name,
        email: email ?? user.email,
        image: avatarUrl ?? user.image,
      })
    await ctx.db.patch("administrators", admin._id, {
      userId,
      name: name ?? admin.name,
      updatedAt: Date.now(),
    })
    return { userId }
  },
})

export const session = query({
  args: {},
  returns: v.union(
    v.object({ name: v.string(), wcaUserId: v.number() }),
    v.null()
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const admin = await adminForUser(ctx, userId)
    if (admin?.active !== true) return null
    const user = await ctx.db.get("users", userId)
    return {
      name: user?.name ?? admin.name ?? `WCA user ${String(admin.wcaUserId)}`,
      wcaUserId: admin.wcaUserId,
    }
  },
})

export const wcaAuthorizeUrl = query({
  args: { state: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: (_ctx, args) =>
    args.state.length < 16 ? null : buildWcaAuthorizeUrl(args.state),
})

export const list = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.string(),
      wcaUserId: v.number(),
      name: v.optional(v.string()),
      active: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    return (await ctx.db.query("administrators").take(1_000)).map((admin) => ({
      id: String(admin._id),
      wcaUserId: admin.wcaUserId,
      name: admin.name,
      active: admin.active,
    }))
  },
})

export const add = mutation({
  args: { wcaUserId: v.number(), name: v.optional(v.string()) },
  returns: v.string(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    if (!Number.isSafeInteger(args.wcaUserId) || args.wcaUserId <= 0) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Enter a valid numeric WCA user ID.",
      })
    }
    const existing = await ctx.db
      .query("administrators")
      .withIndex("by_wca_user_id", (q) => q.eq("wcaUserId", args.wcaUserId))
      .unique()
    const name = normalizeOptionalText(args.name)
    if (existing !== null) {
      await ctx.db.patch("administrators", existing._id, {
        active: true,
        name: name ?? existing.name,
        updatedAt: Date.now(),
      })
      return String(existing._id)
    }
    return String(
      await ctx.db.insert("administrators", {
        wcaUserId: args.wcaUserId,
        name,
        active: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    )
  },
})

export const setActive = mutation({
  args: { administratorId: v.string(), active: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const id = ctx.db.normalizeId("administrators", args.administratorId)
    if (id === null)
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Administrator not found.",
      })
    const target = await ctx.db.get("administrators", id)
    if (target === null)
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Administrator not found.",
      })
    if (!args.active) {
      const active = (await ctx.db.query("administrators").take(1_000)).filter(
        (admin) => admin.active
      )
      if (active.length <= 1 && target.active)
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: "The final active administrator cannot be disabled.",
        })
    }
    await ctx.db.patch("administrators", id, {
      active: args.active,
      updatedAt: Date.now(),
    })
    return null
  },
})
