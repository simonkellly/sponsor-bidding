import { ConvexError, v } from "convex/values"
import { components } from "@/convex/_generated/api"
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "@/convex/_generated/server"
import {
  impersonationBannerValidator,
  impersonationLinkResultValidator,
} from "@/convex/impersonation/validators"
import {
  buildImpersonationBanner,
  getUserName,
  impersonationLinkResult,
  insertImpersonationTicket,
  requireFreshTicket,
} from "@/convex/impersonation/model"
import { createToken } from "@/convex/tokens"
import { requireDirector } from "@/convex/permissions/principal"
import { actorKeyForUser } from "./actorKey"
import { resolveSponsorPortalBaseUrl } from "./siteUrls"

type Ctx = QueryCtx | MutationCtx
type JsonRecord = Record<string, string | number | boolean | null | undefined>

interface ContactView {
  id: string
  sponsorId: string
  name: string
  active: boolean
  portalAccess: boolean
  authUserId?: string
}

async function requireActiveSponsor(ctx: Ctx, sponsorId: string) {
  const sponsor: { active: boolean } | null = await ctx.runQuery(
    components.sponsorship.admin.sponsors.getSponsor,
    { sponsorId }
  )
  if (sponsor?.active !== true) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Active sponsor not found.",
    })
  }
}

function isJsonRecord(value: object): value is JsonRecord {
  return !Array.isArray(value)
}

async function findSponsorSessionByToken(ctx: Ctx, sessionToken: string) {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- adapter boundary
  const result: object | null = await ctx.runQuery(
    components.sponsorAuth.adapter.findOne,
    { model: "session", where: [{ field: "token", value: sessionToken }] }
  )
  return result !== null && isJsonRecord(result) ? result : null
}

function impersonationSessionIdFromSponsorSession(
  ctx: Ctx,
  session: JsonRecord
) {
  const raw = session.impersonationSessionId
  return typeof raw === "string"
    ? ctx.db.normalizeId("impersonationSessions", raw)
    : null
}

function userIdFromSponsorSession(ctx: Ctx, session: JsonRecord) {
  const raw = session.impersonatedByUserId
  return typeof raw === "string" ? ctx.db.normalizeId("users", raw) : null
}

async function requireContact(
  ctx: Ctx,
  contactId: string
): Promise<ContactView> {
  const contact: ContactView | null = await ctx.runQuery(
    components.sponsorship.admin.contacts.getContact,
    { contactId }
  )
  if (contact === null) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Active sponsor contact not found.",
    })
  }
  return contact
}

export const createLink = mutation({
  args: {
    sponsorId: v.string(),
    contactId: v.optional(v.string()),
    reason: v.string(),
  },
  returns: impersonationLinkResultValidator,
  handler: async (ctx, args) => {
    const actorId = await requireDirector(ctx)
    await requireActiveSponsor(ctx, args.sponsorId)
    const contact: ContactView =
      args.contactId === undefined
        ? await ctx.runMutation(
            components.sponsorship.admin.sponsors.ensurePrimaryContact,
            { actorKey: actorKeyForUser(actorId), sponsorId: args.sponsorId }
          )
        : await requireContact(ctx, args.contactId)
    if (contact.sponsorId !== args.sponsorId || !contact.active) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Active sponsor contact not found.",
      })
    }
    if (contact.authUserId === undefined) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Sponsor contact does not have a portal auth account yet.",
      })
    }
    const { token, ticketExpiresAt, sessionExpiresAt } =
      await insertImpersonationTicket(ctx, {
        actorId,
        reason: args.reason,
        target: {
          type: "sponsor",
          sponsorId: args.sponsorId,
          sponsorAuthUserId: contact.authUserId,
          contactId: contact.id,
        },
      })
    return impersonationLinkResult(
      resolveSponsorPortalBaseUrl(),
      "/sponsor/impersonate",
      token,
      ticketExpiresAt,
      sessionExpiresAt
    )
  },
})

export const redeemToken = mutation({
  args: { token: v.string() },
  returns: v.object({
    sessionToken: v.string(),
    sessionExpiresAt: v.number(),
    sponsorName: v.string(),
    actorName: v.string(),
  }),
  handler: async (ctx, args) => {
    const { ticket, now } = await requireFreshTicket(ctx, {
      token: args.token,
      targetType: "sponsor",
    })
    if (ticket.target.type !== "sponsor") {
      throw new ConvexError({
        code: "UNAUTHENTICATED",
        message: "Impersonation link is invalid or expired.",
      })
    }
    const contactId = ticket.target.contactId
    if (contactId === undefined) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Active sponsor contact not found.",
      })
    }
    await requireActiveSponsor(ctx, ticket.target.sponsorId)
    const contact = await requireContact(ctx, contactId)
    if (
      contact.sponsorId !== ticket.target.sponsorId ||
      contact.authUserId !== ticket.target.sponsorAuthUserId ||
      !contact.active ||
      !contact.portalAccess
    ) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Active sponsor contact not found.",
      })
    }
    const sessionToken = createToken()
    await ctx.runMutation(components.sponsorAuth.adapter.create, {
      input: {
        model: "session",
        data: {
          token: sessionToken,
          userId: ticket.target.sponsorAuthUserId,
          expiresAt: ticket.sessionExpiresAt,
          createdAt: now,
          updatedAt: now,
          impersonationSessionId: ticket._id,
          impersonatedByUserId: ticket.createdByUserId,
          impersonationExpiresAt: ticket.sessionExpiresAt,
        },
      },
    })
    await ctx.db.patch("impersonationSessions", ticket._id, {
      redeemedAt: now,
      redeemedSession: { kind: "sponsor", sponsorSessionToken: sessionToken },
    })
    return {
      sessionToken,
      sessionExpiresAt: ticket.sessionExpiresAt,
      sponsorName: contact.name,
      actorName: await getUserName(ctx, ticket.createdByUserId),
    }
  },
})

export const end = mutation({
  args: { sessionToken: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const session = await findSponsorSessionByToken(ctx, args.sessionToken)
    if (session === null || typeof session._id !== "string") return null
    const ticketId = impersonationSessionIdFromSponsorSession(ctx, session)
    if (ticketId !== null) {
      await ctx.db.patch("impersonationSessions", ticketId, {
        endedAt: Date.now(),
      })
    }
    await ctx.runMutation(components.sponsorAuth.adapter.deleteOne, {
      input: {
        model: "session",
        where: [{ field: "_id", value: session._id }],
      },
    })
    return null
  },
})

export const current = query({
  args: { sessionToken: v.string() },
  returns: v.union(impersonationBannerValidator, v.null()),
  handler: async (ctx, args) => {
    const session = await findSponsorSessionByToken(ctx, args.sessionToken)
    if (
      session === null ||
      typeof session.impersonationExpiresAt !== "number" ||
      session.impersonationExpiresAt <= Date.now()
    ) {
      return null
    }
    const ticketId = impersonationSessionIdFromSponsorSession(ctx, session)
    const actorUserId = userIdFromSponsorSession(ctx, session)
    if (ticketId === null || actorUserId === null) return null
    const ticket = await ctx.db.get("impersonationSessions", ticketId)
    if (ticket?.target.type !== "sponsor") return null
    return await buildImpersonationBanner(ctx, {
      ticket,
      actorUserId,
      expiresAt: session.impersonationExpiresAt,
    })
  },
})
