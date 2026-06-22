import type {
  GenericDataModel,
  GenericMutationCtx,
  GenericQueryCtx,
  MutationBuilder,
  QueryBuilder,
} from "convex/server"
import { ConvexError, v, type Infer } from "convex/values"
import { isValidEmail, normalizeEmail } from "../domain/email"
import * as args from "../api/admin-args"
import type { ComponentApi } from "../component/_generated/component"
import {
  auctionAdminView,
  auctionCloseResultView,
  auctionDetailAdminView,
  competitionSponsorshipStatusView,
  contactAdminView,
  sponsorAdminView,
} from "../component/validators"
import type { competitionSnapshot } from "../component/validators"

type Snapshot = Infer<typeof competitionSnapshot>

type AnyCtx<DM extends GenericDataModel> =
  | GenericQueryCtx<DM>
  | GenericMutationCtx<DM>

/**
 * Host bindings for administrator identity and portal-account provisioning.
 * The only thing that differs between HQ (team auth) and the standalone host
 * (WCA admin auth) lives here.
 */
export interface SponsorAdminAuthAdapter<DM extends GenericDataModel> {
  /** Authorize the caller as an administrator and return the audit actor key. */
  actorKey(ctx: AnyCtx<DM>): Promise<string>
  /** Find or create the Better Auth user backing a sponsor/contact. */
  ensureAuthUser(
    ctx: GenericMutationCtx<DM>,
    input: { email: string; name: string }
  ): Promise<string>
  /** Revoke every active portal session for an auth user. */
  revokeSessions(ctx: GenericMutationCtx<DM>, authUserId: string): Promise<void>
  /** Synchronize the Better Auth user with its canonical sponsor/contact. */
  syncUser(
    ctx: GenericMutationCtx<DM>,
    input: {
      authUserId: string
      name: string
      email: string
      avatarUrl?: string
    }
  ): Promise<void>
}

/**
 * Host bindings for turning a host competition key into the immutable snapshot
 * stored on auctions and overrides. HQ rebuilds from its competitions table;
 * the standalone host trusts the snapshot the client already resolved.
 */
export interface SponsorAdminCompetitionAdapter<DM extends GenericDataModel> {
  /** Authoritative snapshot persisted on a newly created auction. */
  auctionSnapshot(
    ctx: GenericMutationCtx<DM>,
    input: { competitionKey: string; competitionSnapshot: Snapshot }
  ): Promise<Snapshot>
  /** Optional hook after an auction is created (e.g. schedule a refresh). */
  onAuctionCreated?(
    ctx: GenericMutationCtx<DM>,
    auctionId: string
  ): Promise<void>
  /** Snapshot persisted on a manual sponsorship override (may be omitted). */
  overrideSnapshot(
    ctx: GenericMutationCtx<DM>,
    input: { competitionKey: string; snapshot?: Snapshot }
  ): Promise<Snapshot | undefined>
}

interface SponsorAdminApiDeps<DM extends GenericDataModel> {
  query: QueryBuilder<DM, "public">
  mutation: MutationBuilder<DM, "public">
  /** The mounted `@si/sponsorship` component (`components.sponsorship`). */
  sponsorship: ComponentApi
  auth: SponsorAdminAuthAdapter<DM>
  competitions: SponsorAdminCompetitionAdapter<DM>
}

function notFound(message: string): never {
  throw new ConvexError({ code: "NOT_FOUND", message })
}

function validEmail(value: string): string {
  const email = normalizeEmail(value)
  if (!isValidEmail(email)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "A valid contact email address is required.",
    })
  }
  return email
}

/**
 * Build the host-facing sponsorship admin API (`sponsorship/admin:*`). Every
 * host exposes these exact paths; the single implementation here is what
 * guarantees HQ and the standalone host cannot drift. Hosts only supply their
 * admin auth + competition adapters.
 *
 * ATOMICITY INVARIANT — every handler below is registered with the host's
 * `mutation` builder, so each runs as a single Convex transaction. The
 * `ctx.runMutation` calls into the sponsorship component AND the Better Auth
 * adapter component therefore commit (or roll back) together: if the component
 * rejects a contact/sponsor write *after* the auth adapter created or revoked a
 * user, the whole transaction aborts and the auth write is undone too — no
 * orphaned auth user, no profile/permission drift. This is the property that
 * lets us sequence "provision auth user → validate-and-write component" (or the
 * reverse) without a compensating outbox. Do NOT move any of this orchestration
 * into an `action`: actions are not transactions, and each nested mutation would
 * then commit independently, reintroducing exactly that partial-application
 * risk. Keep cross-component sequences inside one mutation handler.
 */
export function createSponsorAdminApi<DM extends GenericDataModel>(
  deps: SponsorAdminApiDeps<DM>
) {
  const { query, mutation, auth, competitions: competitionAdapter } = deps
  // Component API references are lazy proxies and must not be object-spread.
  // Keep their generated namespaces intact so references resolve at runtime.
  const {
    sponsors,
    contacts: sponsorContacts,
    auctions,
    competitions: competitionAdmin,
  } = deps.sponsorship.admin

  // --- Sponsors -------------------------------------------------------------

  const listSponsors = query({
    args: {},
    returns: v.array(sponsorAdminView),
    handler: async (ctx) => {
      await auth.actorKey(ctx)
      return await ctx.runQuery(sponsors.listSponsors, {})
    },
  })

  const createSponsor = mutation({
    args: args.createSponsorArgs,
    returns: v.string(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      return await ctx.runMutation(sponsors.createSponsor, { ...a, actorKey })
    },
  })

  const updateSponsor = mutation({
    args: args.updateSponsorArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const [sponsor, contacts] = await Promise.all([
        ctx.runQuery(sponsors.getSponsor, { sponsorId: a.sponsorId }),
        ctx.runQuery(sponsorContacts.listContacts, { sponsorId: a.sponsorId }),
      ])
      if (sponsor === null) notFound("Sponsor not found.")
      await ctx.runMutation(sponsors.updateSponsor, { ...a, actorKey })
      const authUserIds = new Set(
        [
          sponsor.authUserId,
          ...contacts.map((contact) => contact.authUserId),
        ].filter((id): id is string => id !== undefined)
      )
      if (a.active === false) {
        await Promise.all(
          [...authUserIds].map((authUserId) =>
            auth.revokeSessions(ctx, authUserId)
          )
        )
      } else if (
        a.name !== undefined ||
        a.email !== undefined ||
        a.avatarUrl !== undefined
      ) {
        const primary = contacts.find((contact) => contact.isPrimary)
        const authUserId = primary?.authUserId ?? sponsor.authUserId
        if (authUserId !== undefined) {
          await auth.syncUser(ctx, {
            authUserId,
            name: a.name?.trim() ?? primary?.name ?? sponsor.name,
            email: validEmail(a.email ?? primary?.email ?? sponsor.email),
            avatarUrl: a.avatarUrl ?? sponsor.avatarUrl,
          })
        }
      }
      return null
    },
  })

  const sendAccessEmail = mutation({
    args: args.sponsorIdArgs,
    returns: v.object({ sentTo: v.string() }),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const primary = await ctx.runMutation(sponsors.ensurePrimaryContact, {
        actorKey,
        sponsorId: a.sponsorId,
      })
      const authUserId = await auth.ensureAuthUser(ctx, {
        email: primary.email,
        name: primary.name,
      })
      await auth.syncUser(ctx, {
        authUserId,
        email: primary.email,
        name: primary.name,
      })
      return await ctx.runMutation(sponsors.sendAccessEmail, {
        actorKey,
        sponsorId: a.sponsorId,
        authUserId,
      })
    },
  })

  const revokeSessions = mutation({
    args: args.sponsorIdArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      const [sponsor, contacts] = await Promise.all([
        ctx.runQuery(sponsors.getSponsor, { sponsorId: a.sponsorId }),
        ctx.runQuery(sponsorContacts.listContacts, { sponsorId: a.sponsorId }),
      ])
      if (sponsor === null) return null
      const authUserIds = new Set(
        [
          sponsor.authUserId,
          ...contacts.map((contact) => contact.authUserId),
        ].filter((id): id is string => id !== undefined)
      )
      await Promise.all(
        [...authUserIds].map((authUserId) =>
          auth.revokeSessions(ctx, authUserId)
        )
      )
      return null
    },
  })

  // --- Contacts -------------------------------------------------------------

  const listContacts = query({
    args: args.sponsorIdArgs,
    returns: v.array(contactAdminView),
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      return await ctx.runQuery(sponsorContacts.listContacts, a)
    },
  })

  const createContact = mutation({
    args: args.createContactArgs,
    returns: v.string(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const email = validEmail(a.email)
      const authUserId = a.portalAccess
        ? await auth.ensureAuthUser(ctx, { email, name: a.name })
        : undefined
      const contactId = await ctx.runMutation(sponsorContacts.createContact, {
        ...a,
        email,
        authUserId,
        actorKey,
      })
      if (authUserId !== undefined) {
        await auth.syncUser(ctx, { authUserId, email, name: a.name })
      }
      return contactId
    },
  })

  const updateContact = mutation({
    args: args.updateContactArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const contact = await ctx.runQuery(sponsorContacts.getContact, {
        contactId: a.contactId,
      })
      if (contact === null) notFound("Contact not found.")
      const email = a.email === undefined ? contact.email : validEmail(a.email)
      const authUserId =
        a.portalAccess === true && contact.authUserId === undefined
          ? await auth.ensureAuthUser(ctx, {
              email,
              name: a.name ?? contact.name,
            })
          : undefined
      await ctx.runMutation(sponsorContacts.updateContact, {
        ...a,
        ...(a.email === undefined ? {} : { email }),
        authUserId,
        actorKey,
      })
      if (
        contact.authUserId !== undefined &&
        (a.active === false || a.portalAccess === false)
      ) {
        await auth.revokeSessions(ctx, contact.authUserId)
      } else {
        const linkedAuthUserId = authUserId ?? contact.authUserId
        if (linkedAuthUserId !== undefined) {
          await auth.syncUser(ctx, {
            authUserId: linkedAuthUserId,
            name: a.name?.trim() ?? contact.name,
            email,
          })
        }
      }
      return null
    },
  })

  const setPrimaryContact = mutation({
    args: args.contactIdArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      return await ctx.runMutation(sponsorContacts.setPrimaryContact, {
        ...a,
        actorKey,
      })
    },
  })

  const sendContactAccessEmail = mutation({
    args: args.contactIdArgs,
    returns: v.object({ sentTo: v.string() }),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const contact = await ctx.runQuery(sponsorContacts.getContact, {
        contactId: a.contactId,
      })
      if (contact === null) notFound("Contact not found.")
      const authUserId = await auth.ensureAuthUser(ctx, {
        email: contact.email,
        name: contact.name,
      })
      await auth.syncUser(ctx, {
        authUserId,
        email: contact.email,
        name: contact.name,
      })
      return await ctx.runMutation(sponsorContacts.sendContactAccessEmail, {
        actorKey,
        contactId: a.contactId,
        authUserId,
      })
    },
  })

  const revokeContactSessions = mutation({
    args: args.contactIdArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      const contact = await ctx.runQuery(sponsorContacts.getContact, {
        contactId: a.contactId,
      })
      if (contact === null) notFound("Contact not found.")
      if (contact.authUserId !== undefined) {
        await auth.revokeSessions(ctx, contact.authUserId)
      }
      return null
    },
  })

  // --- Auctions -------------------------------------------------------------

  const listAuctions = query({
    args: {},
    returns: v.array(auctionAdminView),
    handler: async (ctx) => {
      await auth.actorKey(ctx)
      return await ctx.runQuery(auctions.listAuctions, {})
    },
  })

  const getAuction = query({
    args: args.auctionIdArgs,
    returns: v.union(auctionDetailAdminView, v.null()),
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      return await ctx.runQuery(auctions.getAuction, a)
    },
  })

  const createAuction = mutation({
    args: args.createAuctionArgs,
    returns: v.string(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const snapshot = await competitionAdapter.auctionSnapshot(ctx, {
        competitionKey: a.competitionKey,
        competitionSnapshot: a.competitionSnapshot,
      })
      const auctionId = await ctx.runMutation(auctions.createAuction, {
        ...a,
        competitionSnapshot: snapshot,
        actorKey,
      })
      await competitionAdapter.onAuctionCreated?.(ctx, auctionId)
      return auctionId
    },
  })

  const updateAuction = mutation({
    args: args.updateAuctionArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      await ctx.runMutation(auctions.updateAuction, { ...a, actorKey })
      return null
    },
  })

  const publishAuction = mutation({
    args: args.auctionIdArgs,
    returns: v.union(v.literal("scheduled"), v.literal("active")),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      return await ctx.runMutation(auctions.publishAuction, { ...a, actorKey })
    },
  })

  const closeAuction = mutation({
    args: args.auctionIdArgs,
    returns: auctionCloseResultView,
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      return await ctx.runMutation(auctions.closeAuction, { ...a, actorKey })
    },
  })

  const removeAuction = mutation({
    args: args.auctionIdArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      return await ctx.runMutation(auctions.removeAuction, { ...a, actorKey })
    },
  })

  // --- Competition sponsorship status --------------------------------------

  const getCompetitionSponsorshipStatus = query({
    args: args.competitionKeyArgs,
    returns: competitionSponsorshipStatusView,
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      return await ctx.runQuery(
        competitionAdmin.getCompetitionSponsorshipStatus,
        a
      )
    },
  })

  // Batch variant so an overrides table resolves every competition's status in
  // one client subscription instead of one per row.
  const getCompetitionSponsorshipStatuses = query({
    args: { competitionKeys: v.array(v.string()) },
    returns: v.array(competitionSponsorshipStatusView),
    handler: async (ctx, a) => {
      await auth.actorKey(ctx)
      return await Promise.all(
        a.competitionKeys.map((competitionKey) =>
          ctx.runQuery(competitionAdmin.getCompetitionSponsorshipStatus, {
            competitionKey,
          })
        )
      )
    },
  })

  const setCompetitionSponsorshipOverride = mutation({
    args: args.setCompetitionSponsorshipOverrideArgs,
    returns: v.null(),
    handler: async (ctx, a) => {
      const actorKey = await auth.actorKey(ctx)
      const snapshot = await competitionAdapter.overrideSnapshot(ctx, {
        competitionKey: a.competitionKey,
        snapshot: a.snapshot,
      })
      return await ctx.runMutation(
        competitionAdmin.setCompetitionSponsorshipOverride,
        {
          actorKey,
          competitionKey: a.competitionKey,
          status: a.status,
          sponsorId: a.sponsorId,
          snapshot,
        }
      )
    },
  })

  return {
    listSponsors,
    createSponsor,
    updateSponsor,
    sendAccessEmail,
    revokeSessions,
    listContacts,
    createContact,
    updateContact,
    setPrimaryContact,
    sendContactAccessEmail,
    revokeContactSessions,
    listAuctions,
    getAuction,
    createAuction,
    updateAuction,
    publishAuction,
    closeAuction,
    removeAuction,
    getCompetitionSponsorshipStatus,
    getCompetitionSponsorshipStatuses,
    setCompetitionSponsorshipOverride,
  }
}
