import { ConvexError } from "convex/values"
import { isValidEmail, normalizeEmail } from "../../domain/email"
import { sanitizeText } from "../../domain/text"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"

export { normalizeEmail }

export function requireValidEmail(email: string, label: string): string {
  const normalized = normalizeEmail(email)
  if (!isValidEmail(normalized)) badRequest(`A valid ${label} is required.`)
  return normalized
}

export function requireSanitizedText(value: string, label: string): string {
  const sanitized = sanitizeText(value)
  if (sanitized.length === 0) badRequest(`${label} is required.`)
  return sanitized
}

export function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

export function notFound(message: string): never {
  throw new ConvexError({ code: "NOT_FOUND", message })
}

export async function assertAuthUserLinkAvailable(
  ctx: MutationCtx,
  authUserId: string | undefined,
  except?: {
    sponsorId?: Id<"sponsors">
    contactId?: Id<"sponsorContacts">
  }
) {
  if (authUserId === undefined) return
  const [sponsor, contact] = await Promise.all([
    ctx.db
      .query("sponsors")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
      .unique(),
    ctx.db
      .query("sponsorContacts")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
      .unique(),
  ])
  if (
    (sponsor !== null && sponsor._id !== except?.sponsorId) ||
    (contact !== null && contact._id !== except?.contactId)
  ) {
    badRequest("This portal account is already linked to another sponsor user.")
  }
}

export function mapContactView(contact: Doc<"sponsorContacts">) {
  return {
    id: String(contact._id),
    sponsorId: String(contact.sponsorId),
    name: contact.name,
    email: contact.email,
    authUserId: contact.authUserId,
    active: contact.active,
    isPrimary: contact.isPrimary,
    receivesCc: contact.receivesCc,
    portalAccess: contact.portalAccess,
    canBid: contact.canBid,
    lastAccessEmailSentAt: contact.lastAccessEmailSentAt,
  }
}

export async function syncSponsorFromPrimaryContact(
  ctx: MutationCtx,
  sponsorId: Id<"sponsors">,
  contact: Doc<"sponsorContacts">,
  actorKey: string
) {
  if (!contact.isPrimary) return
  await ctx.db.patch("sponsors", sponsorId, {
    name: contact.name,
    email: contact.emailNormalized,
    emailNormalized: contact.emailNormalized,
    authUserId: contact.authUserId,
    updatedByKey: actorKey,
    updatedAt: Date.now(),
  })
}

export async function ensurePrimaryContactDoc(
  ctx: MutationCtx,
  sponsor: Doc<"sponsors">,
  actorKey: string
): Promise<Doc<"sponsorContacts">> {
  const contacts = await ctx.db
    .query("sponsorContacts")
    .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsor._id))
    .take(1_000)
  const existing = contacts.find((contact) => contact.isPrimary)
  if (existing !== undefined) return existing
  const now = Date.now()
  const contactId = await ctx.db.insert("sponsorContacts", {
    sponsorId: sponsor._id,
    name: sponsor.name,
    email: sponsor.emailNormalized,
    emailNormalized: sponsor.emailNormalized,
    authUserId: sponsor.authUserId,
    active: true,
    isPrimary: true,
    receivesCc: false,
    portalAccess: true,
    canBid: true,
    lastAccessEmailSentAt: sponsor.lastAccessEmailSentAt,
    createdByKey: actorKey,
    updatedByKey: actorKey,
    updatedAt: now,
  })
  const contact = await ctx.db.get("sponsorContacts", contactId)
  if (contact === null) notFound("Failed to create primary sponsor contact.")
  return contact
}
