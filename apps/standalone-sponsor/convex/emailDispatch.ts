"use node"

import { dispatchSponsorshipEmails } from "@si/sponsorship/server/email-dispatch"
import { v } from "convex/values"
import { components } from "./_generated/api"
import { env, internalAction } from "./_generated/server"
import { z } from "zod"

function requiredEnv(name: string, value: string) {
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new Error(`Missing ${name}.`)
  }
  return trimmed
}

export const run = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const apiKey = requiredEnv("RESEND_API_KEY", env.RESEND_API_KEY)
    const from = requiredEnv("SPONSOR_EMAIL_FROM", env.SPONSOR_EMAIL_FROM)
    await dispatchSponsorshipEmails(ctx, components.sponsorship, {
      brand: {
        organisationName: requiredEnv(
          "ORGANISATION_NAME",
          env.ORGANISATION_NAME
        ),
        supportEmail: requiredEnv(
          "SPONSOR_SUPPORT_EMAIL",
          env.SPONSOR_SUPPORT_EMAIL
        ),
      },
      resolvePortalUrl: (dispatch) =>
        dispatch.auctionId === undefined
          ? undefined
          : `${requiredEnv("SPONSOR_SITE_URL", env.SPONSOR_SITE_URL).replace(/\/$/, "")}/auctions/${dispatch.auctionId}`,
      resolveGuideUrl: () =>
        `${requiredEnv("SPONSOR_SITE_URL", env.SPONSOR_SITE_URL).replace(/\/$/, "")}/guide`,
      resolveAdminUrl: () =>
        requiredEnv("SITE_URL", env.SITE_URL).replace(/\/$/, ""),
      resolveFinanceRecipients: () =>
        Promise.resolve(
          env.SPONSOR_FINANCE_EMAILS.split(",")
            .map((email) => email.trim())
            .filter((email) => email.length > 0)
        ),
      sendEmail: async ({ to, cc, subject, text, html }) => {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ from, to, cc, subject, text, html }),
        })
        if (!response.ok) {
          throw new Error(`Email provider returned ${String(response.status)}.`)
        }
        const result = z
          .object({ id: z.string().optional() })
          .safeParse(await response.json())
        return { emailId: result.success ? result.data.id : undefined }
      },
    })
    return null
  },
})
