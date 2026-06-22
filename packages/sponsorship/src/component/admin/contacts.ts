import { v } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import { mutation, query } from "../_generated/server"
import { enqueueAccessEmail } from "../emailOutbox"
import { contactAdminView } from "../validators"
import {
  assertAuthUserLinkAvailable,
  badRequest,
  mapContactView,
  notFound,
  requireSanitizedText,
  requireValidEmail,
  syncSponsorFromPrimaryContact,
} from "./shared"

export const listContacts = query({
  args: { sponsorId: v.string() },
  returns: v.array(contactAdminView),
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    if (sponsorId === null) return []
    const contacts = await ctx.db
      .query("sponsorContacts")
      .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", sponsorId))
      .take(1_000)
    return contacts.map(mapContactView)
  },
})

export const getContact = query({
  args: { contactId: v.string() },
  returns: v.union(contactAdminView, v.null()),
  handler: async (ctx, args) => {
    const contactId = ctx.db.normalizeId("sponsorContacts", args.contactId)
    const contact =
      contactId === null ? null : await ctx.db.get("sponsorContacts", contactId)
    return contact === null ? null : mapContactView(contact)
  },
})

export const createContact = mutation({
  args: {
    actorKey: v.string(),
    sponsorId: v.string(),
    name: v.string(),
    email: v.string(),
    authUserId: v.optional(v.string()),
    receivesCc: v.boolean(),
    portalAccess: v.boolean(),
    canBid: v.boolean(),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const sponsorId = ctx.db.normalizeId("sponsors", args.sponsorId)
    if (
      sponsorId === null ||
      (await ctx.db.get("sponsors", sponsorId)) === null
    ) {
      notFound("Sponsor not found.")
    }
    const name = requireSanitizedText(args.name, "Contact name")
    const email = args.email.trim()
    const emailNormalized = requireValidEmail(email, "contact email address")
    const duplicate = await ctx.db
      .query("sponsorContacts")
      .withIndex("by_email_normalized", (q) =>
        q.eq("emailNormalized", emailNormalized)
      )
      .unique()
    if (duplicate !== null)
      badRequest("A contact with this email already exists.")
    const sponsorWithEmail = await ctx.db
      .query("sponsors")
      .withIndex("by_email_normalized", (q) =>
        q.eq("emailNormalized", emailNormalized)
      )
      .unique()
    if (sponsorWithEmail !== null) {
      badRequest("This email is already used by a sponsor account.")
    }
    await assertAuthUserLinkAvailable(ctx, args.authUserId)
    const now = Date.now()
    const contactId = await ctx.db.insert("sponsorContacts", {
      sponsorId,
      name,
      email,
      emailNormalized,
      authUserId: args.authUserId,
      active: true,
      isPrimary: false,
      receivesCc: args.receivesCc,
      portalAccess: args.portalAccess,
      canBid: args.canBid && args.portalAccess,
      createdByKey: args.actorKey,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    return String(contactId)
  },
})

export const updateContact = mutation({
  args: {
    actorKey: v.string(),
    contactId: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    active: v.optional(v.boolean()),
    receivesCc: v.optional(v.boolean()),
    portalAccess: v.optional(v.boolean()),
    canBid: v.optional(v.boolean()),
    authUserId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contactId = ctx.db.normalizeId("sponsorContacts", args.contactId)
    const contact =
      contactId === null ? null : await ctx.db.get("sponsorContacts", contactId)
    if (contact === null || contactId === null) notFound("Contact not found.")
    const sponsor = await ctx.db.get("sponsors", contact.sponsorId)
    if (sponsor === null) notFound("Sponsor not found.")
    const patch: Partial<Doc<"sponsorContacts">> = {
      updatedByKey: args.actorKey,
      updatedAt: Date.now(),
    }
    if (args.name !== undefined) {
      patch.name = requireSanitizedText(args.name, "Contact name")
    }
    if (args.email !== undefined) {
      const email = args.email.trim()
      const emailNormalized = requireValidEmail(email, "contact email address")
      if (emailNormalized !== contact.emailNormalized) {
        const duplicate = await ctx.db
          .query("sponsorContacts")
          .withIndex("by_email_normalized", (q) =>
            q.eq("emailNormalized", emailNormalized)
          )
          .unique()
        if (duplicate !== null && duplicate._id !== contactId) {
          badRequest("A contact with this email already exists.")
        }
        const sponsorWithEmail = await ctx.db
          .query("sponsors")
          .withIndex("by_email_normalized", (q) =>
            q.eq("emailNormalized", emailNormalized)
          )
          .unique()
        if (
          sponsorWithEmail !== null &&
          sponsorWithEmail._id !== contact.sponsorId
        ) {
          badRequest("This email is already used by a sponsor account.")
        }
      }
      patch.email = email
      patch.emailNormalized = emailNormalized
    }
    if (args.active !== undefined) patch.active = args.active
    if (args.active === false && contact.isPrimary) {
      badRequest("Cannot archive the primary sponsor contact.")
    }
    if (args.active === true && !contact.active && !sponsor.active) {
      badRequest("Cannot unarchive a contact while the sponsor is archived.")
    }
    if (args.receivesCc !== undefined) patch.receivesCc = args.receivesCc
    const nextPortalAccess = args.portalAccess ?? contact.portalAccess
    if (args.portalAccess !== undefined) patch.portalAccess = args.portalAccess
    if (args.canBid !== undefined || args.portalAccess !== undefined) {
      const nextCanBid = args.canBid ?? contact.canBid
      patch.canBid = nextCanBid && nextPortalAccess
    }
    if (args.authUserId !== undefined) {
      await assertAuthUserLinkAvailable(ctx, args.authUserId, {
        sponsorId: contact.sponsorId,
        contactId,
      })
      patch.authUserId = args.authUserId
    }
    if (args.active === false) patch.portalAccess = false
    await ctx.db.patch("sponsorContacts", contactId, patch)
    const refreshed = await ctx.db.get("sponsorContacts", contactId)
    if (refreshed !== null) {
      await syncSponsorFromPrimaryContact(
        ctx,
        refreshed.sponsorId,
        refreshed,
        args.actorKey
      )
    }
    return null
  },
})

export const setPrimaryContact = mutation({
  args: { actorKey: v.string(), contactId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contactId = ctx.db.normalizeId("sponsorContacts", args.contactId)
    const contact =
      contactId === null ? null : await ctx.db.get("sponsorContacts", contactId)
    if (contact === null || contactId === null) notFound("Contact not found.")
    if (!contact.active) {
      badRequest("Cannot promote an archived contact to primary.")
    }
    const sponsor = await ctx.db.get("sponsors", contact.sponsorId)
    if (sponsor === null || !sponsor.active) notFound("Sponsor not found.")
    const now = Date.now()
    const siblings = await ctx.db
      .query("sponsorContacts")
      .withIndex("by_sponsor_id", (q) => q.eq("sponsorId", contact.sponsorId))
      .take(1_000)
    await Promise.all(
      siblings
        .filter((row) => row.isPrimary && row._id !== contactId)
        .map((row) =>
          ctx.db.patch("sponsorContacts", row._id, {
            isPrimary: false,
            updatedByKey: args.actorKey,
            updatedAt: now,
          })
        )
    )
    await ctx.db.patch("sponsorContacts", contactId, {
      isPrimary: true,
      receivesCc: false,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    const refreshed = await ctx.db.get("sponsorContacts", contactId)
    if (refreshed !== null) {
      await syncSponsorFromPrimaryContact(
        ctx,
        contact.sponsorId,
        refreshed,
        args.actorKey
      )
    }
    return null
  },
})

export const sendContactAccessEmail = mutation({
  args: {
    actorKey: v.string(),
    contactId: v.string(),
    authUserId: v.string(),
  },
  returns: v.object({ sentTo: v.string() }),
  handler: async (ctx, args) => {
    const contactId = ctx.db.normalizeId("sponsorContacts", args.contactId)
    const contact =
      contactId === null ? null : await ctx.db.get("sponsorContacts", contactId)
    if (contact === null || contactId === null) notFound("Contact not found.")
    if (!contact.active) badRequest("This sponsor contact is archived.")
    const sponsor = await ctx.db.get("sponsors", contact.sponsorId)
    if (sponsor === null || !sponsor.active) {
      notFound("Active sponsor not found.")
    }
    await assertAuthUserLinkAvailable(ctx, args.authUserId, { contactId })
    const now = Date.now()
    await ctx.db.patch("sponsorContacts", contactId, {
      portalAccess: true,
      authUserId: args.authUserId,
      lastAccessEmailSentAt: now,
      updatedByKey: args.actorKey,
      updatedAt: now,
    })
    const refreshed =
      (await ctx.db.get("sponsorContacts", contactId)) ?? contact
    await syncSponsorFromPrimaryContact(
      ctx,
      contact.sponsorId,
      refreshed,
      args.actorKey
    )
    await enqueueAccessEmail(ctx, { sponsor, contact: refreshed })
    return { sentTo: refreshed.email }
  },
})
