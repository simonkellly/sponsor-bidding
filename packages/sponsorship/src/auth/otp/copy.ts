import type {
  OtpEmailTemplateCopy,
  SponsorOtpAuthType,
  SponsorPortalOtpPurpose,
} from "./types"

const OTP_EMAIL_TITLES: Record<SponsorPortalOtpPurpose, string> = {
  "sign in": "Your sign-in code",
  "verify your email": "Your email verification code",
  "change your email": "Your email change code",
}

const OTP_AUTH_SUBJECTS: Record<SponsorOtpAuthType, string> = {
  "sign-in": "Speedcubing Ireland Sponsor Portal sign-in code",
  "forget-password": "Speedcubing Ireland Sponsor Portal sign-in code",
  "email-verification":
    "Speedcubing Ireland Sponsor Portal email verification code",
  "change-email": "Speedcubing Ireland Sponsor Portal email change code",
}

export function sponsorOtpAuthEmailSubject(type: SponsorOtpAuthType): string {
  return OTP_AUTH_SUBJECTS[type]
}

export function sponsorOtpPurposeFromAuthType(
  type: SponsorOtpAuthType
): SponsorPortalOtpPurpose {
  switch (type) {
    case "sign-in":
    case "forget-password":
      return "sign in"
    case "email-verification":
      return "verify your email"
    case "change-email":
      return "change your email"
  }
}

export function sponsorOtpEmailTemplateCopy(props: {
  purposeLabel: SponsorPortalOtpPurpose
  otp: string
  expiresInMinutes: number
}): OtpEmailTemplateCopy {
  return {
    preview: `${props.otp} is your Speedcubing Ireland Sponsor Portal code`,
    title: OTP_EMAIL_TITLES[props.purposeLabel],
    subtitle: `Use the code below to ${props.purposeLabel} on the Speedcubing Ireland Sponsor Portal.`,
    ctaLabel: "Open sponsor portal",
  }
}
