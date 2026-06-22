import type { GenericDataModel } from "convex/server"
import { createApi } from "@convex-dev/better-auth"
import { crossDomain } from "@convex-dev/better-auth/plugins"
import type { GenericCtx } from "@convex-dev/better-auth/utils"
import type { BetterAuthOptions } from "better-auth"
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins"
import {
  sponsorOtpAuthEmailSubject,
  sponsorOtpPurposeFromAuthType,
} from "../auth/otp/copy"
import { buildSponsorPortalOtpEmail } from "../auth/otp/render"

export const SPONSOR_AUTH_BASE_PATH = "/api/sponsor-auth"
export const SPONSOR_OTP_EXPIRES_SECONDS = 60 * 60
export const SPONSOR_AUTH_DEV_SECRET =
  "dev-only-sponsor-auth-secret-change-in-production"

type SponsorOtpType = Parameters<
  EmailOTPOptions["sendVerificationOTP"]
>[0]["type"]

export interface SponsorAuthSecretSource {
  readonly SPONSOR_BETTER_AUTH_SECRET: string | undefined
  readonly BETTER_AUTH_SECRET: string | undefined
}

export interface SponsorAuthRuntimeConfig {
  readonly appName: string
  readonly baseUrl: string
  readonly sponsorSiteOrigin: string
  readonly secret: string
  readonly trustedOrigins: readonly string[]
  readonly portalLoginUrl: string
  readonly senderAddress: string
  readonly otpExpiresSeconds?: number
}

export const SPONSOR_AUTH_ANALYSIS_CONFIG = {
  appName: "Speedcubing Ireland Sponsor Portal",
  baseUrl: "http://localhost:3210",
  sponsorSiteOrigin: "http://localhost:5174",
  secret: SPONSOR_AUTH_DEV_SECRET,
  trustedOrigins: [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:3000",
    "https://hq.speedcubing.ie",
  ],
  portalLoginUrl: "http://localhost:5174/login",
  senderAddress: "sponsorship@speedcubingireland.com",
} as const satisfies SponsorAuthRuntimeConfig

export interface SponsorOtpEmailPayload {
  recipientEmail: string
  senderAddress: string
  subject: string
  htmlBody: string
  plainTextBody: string
}

export function trimTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value
}

export function uniqueOrigins(values: (string | undefined)[]): string[] {
  const normalized = values
    .filter((value): value is string => typeof value === "string")
    .map((value) => trimTrailingSlash(value))
    .filter((value) => value.length > 0)
  return [...new Set(normalized)]
}

export function resolveSponsorAuthSecret(
  requireConfiguredSecret: boolean,
  source: SponsorAuthSecretSource,
  devSecret: string = SPONSOR_AUTH_DEV_SECRET
): string {
  const configured =
    source.SPONSOR_BETTER_AUTH_SECRET ?? source.BETTER_AUTH_SECRET
  if (configured !== undefined && configured.length >= 32) {
    return configured
  }
  if (requireConfiguredSecret) {
    throw new Error(
      "Missing BETTER_AUTH_SECRET/SPONSOR_BETTER_AUTH_SECRET (min 32 chars)."
    )
  }
  return devSecret
}

export function resolveSponsorAuthSecretForBaseUrl(
  baseUrl: string,
  configuredSecret: string | undefined,
  devSecret: string = SPONSOR_AUTH_DEV_SECRET
): string {
  const configured = configuredSecret?.trim()
  if (configured !== undefined && configured.length >= 32) return configured
  const hostname = new URL(baseUrl).hostname
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return devSecret
  }
  throw new Error("SPONSOR_BETTER_AUTH_SECRET must be at least 32 characters.")
}

export async function buildSponsorOtpEmail(args: {
  email: string
  otp: string
  type: SponsorOtpType
  portalLoginUrl: string
  senderAddress: string
  otpExpiresSeconds?: number
}): Promise<SponsorOtpEmailPayload> {
  const otpExpiresSeconds =
    args.otpExpiresSeconds ?? SPONSOR_OTP_EXPIRES_SECONDS
  const expiresInMinutes = Math.floor(otpExpiresSeconds / 60)
  const purposeLabel = sponsorOtpPurposeFromAuthType(args.type)
  const { html: htmlBody, plainText: plainTextBody } =
    await buildSponsorPortalOtpEmail({
      otp: args.otp,
      purposeLabel,
      expiresInMinutes,
      portalUrl: args.portalLoginUrl,
    })
  return {
    recipientEmail: args.email,
    senderAddress: args.senderAddress,
    subject: sponsorOtpAuthEmailSubject(args.type),
    htmlBody,
    plainTextBody,
  }
}

export interface CreateSponsorAuthOptionsInput<
  DM extends GenericDataModel = GenericDataModel,
> {
  ctx: GenericCtx<DM>
  config: SponsorAuthRuntimeConfig
  database: BetterAuthOptions["database"]
  deliverOtp: (
    ctx: GenericCtx<DM>,
    otpEmail: SponsorOtpEmailPayload
  ) => Promise<void>
}

export function createSponsorAuthOptions<
  DM extends GenericDataModel = GenericDataModel,
>(input: CreateSponsorAuthOptionsInput<DM>): BetterAuthOptions {
  const otpExpiresSeconds =
    input.config.otpExpiresSeconds ?? SPONSOR_OTP_EXPIRES_SECONDS

  return {
    appName: input.config.appName,
    baseURL: trimTrailingSlash(input.config.baseUrl),
    basePath: SPONSOR_AUTH_BASE_PATH,
    secret: input.config.secret,
    trustedOrigins: [...input.config.trustedOrigins],
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
    database: input.database,
    user: {
      additionalFields: {
        userId: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: false,
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 12 * 60 * 60,
    },
    plugins: [
      crossDomain({
        siteUrl: input.config.sponsorSiteOrigin,
      }),
      emailOTP({
        disableSignUp: true,
        expiresIn: otpExpiresSeconds,
        storeOTP: "hashed",
        allowedAttempts: 5,
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (!("runMutation" in input.ctx) && !("runAction" in input.ctx)) {
            throw new Error(
              "sendVerificationOTP requires a mutation or action context"
            )
          }
          const otpEmail = await buildSponsorOtpEmail({
            email,
            otp,
            type,
            portalLoginUrl: input.config.portalLoginUrl,
            senderAddress: input.config.senderAddress,
            otpExpiresSeconds,
          })
          await input.deliverOtp(input.ctx, otpEmail)
        },
      }),
    ],
  }
}

export function createSponsorAuthAdapterApi<
  DM extends GenericDataModel = GenericDataModel,
>(
  schema: Parameters<typeof createApi>[0],
  optionsBuilder: (ctx: GenericCtx<DM>) => BetterAuthOptions
) {
  const api = createApi(schema, optionsBuilder)
  return {
    create: api.create,
    findOne: api.findOne,
    findMany: api.findMany,
    updateOne: api.updateOne,
    updateMany: api.updateMany,
    deleteOne: api.deleteOne,
    deleteMany: api.deleteMany,
  }
}
