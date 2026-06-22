import { query, mutation } from "@/convex/_generated/server"
import { api, components } from "@/convex/_generated/api"
import { v, type Infer } from "convex/values"
import type { ImpersonationLinkResult } from "@/convex/impersonation/validators"
import {
  contactAdminView,
  sponsorAdminView,
} from "@si/sponsorship/component/validators"
import { requireDirector } from "@/convex/permissions/principal"

type ManagerSponsor = Infer<typeof sponsorAdminView>
type ManagerContact = Infer<typeof contactAdminView>

export const listSponsors = query({
  args: {},
  returns: v.array(sponsorAdminView),
  handler: async (ctx): Promise<ManagerSponsor[]> => {
    await requireDirector(ctx)
    return await ctx.runQuery(
      components.sponsorship.admin.sponsors.listSponsors,
      {}
    )
  },
})

export const listContactsBySponsor = query({
  args: { sponsorId: v.string() },
  returns: v.array(contactAdminView),
  handler: async (ctx, args): Promise<ManagerContact[]> => {
    await requireDirector(ctx)
    return await ctx.runQuery(
      components.sponsorship.admin.contacts.listContacts,
      args
    )
  },
})

export const createLink = mutation({
  args: {
    sponsorId: v.string(),
    contactId: v.optional(v.string()),
    reason: v.string(),
  },
  handler: async (ctx, args): Promise<ImpersonationLinkResult> => {
    return await ctx.runMutation(api.sponsorship.impersonation.createLink, {
      sponsorId: args.sponsorId,
      contactId: args.contactId,
      reason: args.reason,
    })
  },
})
