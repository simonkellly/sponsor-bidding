export const SPONSOR_PORTAL_OTP_PURPOSES = [
  "sign in",
  "verify your email",
  "change your email",
] as const

export type SponsorPortalOtpPurpose =
  (typeof SPONSOR_PORTAL_OTP_PURPOSES)[number]

export const SPONSOR_OTP_AUTH_TYPES = [
  "sign-in",
  "forget-password",
  "email-verification",
  "change-email",
] as const

export type SponsorOtpAuthType = (typeof SPONSOR_OTP_AUTH_TYPES)[number]

export interface SponsorPortalOtpEmailProps {
  otp: string
  purposeLabel: SponsorPortalOtpPurpose
  expiresInMinutes: number
  portalUrl: string
}

export interface OtpEmailTemplateCopy {
  preview: string
  title: string
  subtitle: string
  ctaLabel: string
}
