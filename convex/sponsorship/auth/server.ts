import { createClient } from "@convex-dev/better-auth"
import type { GenericCtx } from "@convex-dev/better-auth/utils"
import { betterAuth } from "better-auth"
import { components, internal } from "@/convex/_generated/api"
import type { DataModel } from "@/convex/_generated/dataModel"
import { env } from "@/convex/_generated/server"
import {
  getSponsorshipSenderAddress,
  resolveSponsorPortalBaseUrlForAuth,
  resolveSponsorPortalOriginForAuth,
  sponsorPortalLoginUrl,
} from "@/convex/sponsorship/siteUrls"
import {
  buildSponsorOtpEmail as buildSharedSponsorOtpEmail,
  createSponsorAuthOptions as createSharedSponsorAuthOptions,
  resolveSponsorAuthSecret,
  SPONSOR_AUTH_ANALYSIS_CONFIG,
  uniqueOrigins,
  type SponsorAuthRuntimeConfig,
} from "@si/sponsorship/server/sponsor-auth"
import schema from "./component/sponsorAuth/schema"

export {
  resolveSponsorAuthSecret,
  SPONSOR_AUTH_ANALYSIS_CONFIG,
  trimTrailingSlash,
  uniqueOrigins,
  type SponsorAuthRuntimeConfig,
} from "@si/sponsorship/server/sponsor-auth"

export const sponsorAuthComponent = createClient<DataModel, typeof schema>(
  components.sponsorAuth,
  {
    local: { schema },
  }
)

export function resolveSponsorAuthRuntimeConfig(options?: {
  requireConfiguredSecret?: boolean
}): SponsorAuthRuntimeConfig {
  return {
    appName: "Speedcubing Ireland Sponsor Portal",
    baseUrl:
      process.env.CONVEX_SITE_URL ?? SPONSOR_AUTH_ANALYSIS_CONFIG.baseUrl,
    sponsorSiteOrigin: resolveSponsorPortalOriginForAuth(),
    secret: resolveSponsorAuthSecret(
      options?.requireConfiguredSecret ?? false,
      env
    ),
    trustedOrigins: uniqueOrigins([
      env.SPONSOR_SITE_URL,
      env.SITE_URL,
      process.env.NEXT_PUBLIC_SITE_URL,
      resolveSponsorPortalBaseUrlForAuth(),
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:3000",
      "https://hq.speedcubing.ie",
    ]),
    portalLoginUrl: sponsorPortalLoginUrl(),
    senderAddress: getSponsorshipSenderAddress(),
  }
}

export async function buildSponsorOtpEmail(args: {
  email: string
  otp: string
  type: Parameters<typeof buildSharedSponsorOtpEmail>[0]["type"]
}) {
  return buildSharedSponsorOtpEmail({
    ...args,
    portalLoginUrl: sponsorPortalLoginUrl(),
    senderAddress: getSponsorshipSenderAddress(),
  })
}

export function createSponsorAuthOptions(
  ctx: GenericCtx<DataModel>,
  config: SponsorAuthRuntimeConfig
) {
  return createSharedSponsorAuthOptions({
    ctx,
    config,
    database: sponsorAuthComponent.adapter(ctx),
    deliverOtp: async (deliveryCtx, otpEmail) => {
      if (!("runMutation" in deliveryCtx)) {
        throw new Error(
          "sendVerificationOTP requires a mutation or action context"
        )
      }
      await deliveryCtx.runMutation(
        internal.sponsorship.emailDispatch.deliver,
        {
          to: [otpEmail.recipientEmail],
          subject: otpEmail.subject,
          html: otpEmail.htmlBody,
          text: otpEmail.plainTextBody,
        }
      )
    },
  })
}

export function createSponsorAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(
    createSponsorAuthOptions(
      ctx,
      resolveSponsorAuthRuntimeConfig({ requireConfiguredSecret: true })
    )
  )
}
