import { dispatchSponsorshipEmails } from "@si/sponsorship/server/email-dispatch"
import { v } from "convex/values"
import { components, internal } from "@/convex/_generated/api"
import {
  env,
  internalAction,
  internalMutation,
  internalQuery,
} from "@/convex/_generated/server"
import { TEAM_NAMES } from "@/convex/permissions/shared"
import { resend } from "@/convex/sendEmails"
import { listMembersForTeams } from "@/convex/teams/model"
import {
  getSponsorshipSenderAddress,
  sponsorPortalAuctionUrl,
  sponsorPortalGuideUrl,
  sponsorshipAdminPageUrl,
  sponsorPortalLoginUrl,
} from "./siteUrls"

export const deliver = internalMutation({
  args: {
    to: v.array(v.string()),
    cc: v.optional(v.array(v.string())),
    subject: v.string(),
    text: v.string(),
    html: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const cc = (args.cc ?? []).filter(
      (address) => address.length > 0 && !args.to.includes(address)
    )
    await resend.sendEmail(ctx, {
      from: getSponsorshipSenderAddress(),
      to: args.to,
      ...(cc.length > 0 ? { cc } : {}),
      subject: args.subject,
      text: args.text,
      ...(args.html !== undefined ? { html: args.html } : {}),
    })
    return null
  },
})

export const financeRecipients = internalQuery({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const memberIds = await listMembersForTeams(ctx, [TEAM_NAMES.FINANCE])
    const members = await Promise.all(
      [...memberIds].map((userId) => ctx.db.get("users", userId))
    )
    return members.flatMap((user) => {
      const email = user?.email?.trim()
      return email === undefined || email.length === 0 ? [] : [email]
    })
  },
})

export const repairSchedules = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ctx.runMutation(components.sponsorship.lifecycle.repairSchedules, {})
    return null
  },
})

export const run = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const organisationName = env.SPONSOR_ORGANISATION_NAME?.trim()
    const supportEmail = env.SPONSOR_SUPPORT_EMAIL?.trim()
    if (
      organisationName === undefined ||
      organisationName.length === 0 ||
      supportEmail === undefined ||
      supportEmail.length === 0
    ) {
      throw new Error(
        "SPONSOR_ORGANISATION_NAME and SPONSOR_SUPPORT_EMAIL are required."
      )
    }
    await dispatchSponsorshipEmails(ctx, components.sponsorship, {
      brand: { organisationName, supportEmail },
      resolvePortalUrl: (dispatch) =>
        dispatch.auctionId === undefined
          ? sponsorPortalLoginUrl()
          : sponsorPortalAuctionUrl(dispatch.auctionId),
      resolveGuideUrl: sponsorPortalGuideUrl,
      resolveAdminUrl: sponsorshipAdminPageUrl,
      resolveFinanceRecipients: () =>
        ctx.runQuery(internal.sponsorship.emailDispatch.financeRecipients, {}),
      sendEmail: async ({ to, cc, subject, text, html }) => {
        await ctx.runMutation(internal.sponsorship.emailDispatch.deliver, {
          to,
          cc,
          subject,
          text,
          html,
        })
        return {}
      },
    })
    return null
  },
})
