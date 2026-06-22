import { createClient } from "@convex-dev/better-auth"
import type { GenericCtx } from "@convex-dev/better-auth/utils"
import { components } from "../_generated/api"
import type { DataModel } from "../_generated/dataModel"
import { env } from "../_generated/server"
import schema from "@si/sponsorship/auth/schema"
import {
  createSponsorAuthOptions as createSharedSponsorAuthOptions,
  resolveSponsorAuthSecretForBaseUrl,
  SPONSOR_AUTH_ANALYSIS_CONFIG,
  type SponsorAuthRuntimeConfig,
  type SponsorOtpEmailPayload,
} from "@si/sponsorship/server/sponsor-auth"

function required(name: string, value: string | undefined) {
  const trimmed = value?.trim()
  if (trimmed === undefined || trimmed.length === 0)
    throw new Error(`Missing ${name}.`)
  return trimmed
}

function configuredValue(value: string | undefined, fallback: string) {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed.length === 0 ? fallback : trimmed
}

async function deliverOtpViaResend(otpEmail: SponsorOtpEmailPayload) {
  const apiKey = required("RESEND_API_KEY", env.RESEND_API_KEY)
  const from = required("SPONSOR_EMAIL_FROM", env.SPONSOR_EMAIL_FROM)
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [otpEmail.recipientEmail],
      subject: otpEmail.subject,
      html: otpEmail.htmlBody,
      text: otpEmail.plainTextBody,
    }),
  })
  if (!response.ok) throw new Error("Failed to send sponsor sign-in code.")
}

export const sponsorAuthComponent = createClient<DataModel, typeof schema>(
  components.sponsorAuth,
  { local: { schema } }
)

function resolveStandaloneSponsorAuthRuntimeConfig(): SponsorAuthRuntimeConfig {
  const baseUrl = configuredValue(
    process.env.CONVEX_SITE_URL,
    SPONSOR_AUTH_ANALYSIS_CONFIG.baseUrl
  )
  const sponsorSite = configuredValue(
    env.SPONSOR_SITE_URL,
    SPONSOR_AUTH_ANALYSIS_CONFIG.sponsorSiteOrigin
  ).replace(/\/$/, "")
  const adminSite = configuredValue(
    env.SITE_URL,
    "http://localhost:5175"
  ).replace(/\/$/, "")

  return {
    appName: configuredValue(env.ORGANISATION_NAME, "Sponsor Portal"),
    baseUrl,
    sponsorSiteOrigin: sponsorSite,
    secret: resolveSponsorAuthSecretForBaseUrl(
      baseUrl,
      env.SPONSOR_BETTER_AUTH_SECRET
    ),
    trustedOrigins: [sponsorSite, adminSite],
    portalLoginUrl: `${sponsorSite}/login`,
    senderAddress: required("SPONSOR_EMAIL_FROM", env.SPONSOR_EMAIL_FROM),
  }
}

export function sponsorAuthOptions(ctx: GenericCtx<DataModel>) {
  return createSharedSponsorAuthOptions({
    ctx,
    config: resolveStandaloneSponsorAuthRuntimeConfig(),
    database: sponsorAuthComponent.adapter(ctx),
    deliverOtp: async (_ctx, otpEmail) => deliverOtpViaResend(otpEmail),
  })
}
