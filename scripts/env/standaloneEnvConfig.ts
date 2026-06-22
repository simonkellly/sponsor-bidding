import type { EnvSetupSpec } from "../../convex/envConfig.ts"

export const STANDALONE_URL_ENV_SETUP = [
  {
    key: "SITE_URL",
    group: "URLs",
    kind: "prompt",
    description: "Standalone admin frontend origin.",
    defaultValue: "http://localhost:5175",
  },
  {
    key: "SPONSOR_SITE_URL",
    group: "URLs",
    kind: "prompt",
    description: "Sponsor portal frontend origin.",
    defaultValue: "http://localhost:5174",
  },
] as const satisfies readonly EnvSetupSpec[]

export const STANDALONE_AUTH_ENV_SETUP = [
  {
    key: "AUTH_WCA_ID",
    group: "WCA",
    kind: "prompt",
    description: "WCA OAuth client ID for standalone administrators.",
  },
  {
    key: "AUTH_WCA_SECRET",
    group: "WCA",
    kind: "prompt",
    description: "WCA OAuth client secret for standalone administrators.",
    sensitive: true,
  },
  {
    key: "BOOTSTRAP_WCA_USER_ID",
    group: "WCA",
    kind: "prompt",
    description:
      "Numeric WCA user ID allowed to create the first administrator.",
  },
] as const satisfies readonly EnvSetupSpec[]

export const STANDALONE_SERVICE_WCA_ENV_SETUP = [
  {
    key: "SERVICE_WCA_ID",
    group: "WCA",
    kind: "prompt",
    description: "WCA OAuth client ID for the service account.",
  },
  {
    key: "SERVICE_WCA_SECRET",
    group: "WCA",
    kind: "prompt",
    description: "WCA OAuth client secret for the service account.",
    sensitive: true,
  },
  {
    key: "SERVICE_WCA_REFRESH_TOKEN",
    group: "WCA",
    kind: "prompt",
    description: "Refresh token for the WCA service account.",
    sensitive: true,
  },
  {
    key: "SERVICE_WCA_ACCESS_TOKEN",
    group: "WCA",
    kind: "prompt",
    description: "Optional temporary access token for local development.",
    sensitive: true,
    optional: true,
  },
  {
    key: "WCA_BASE_URL",
    group: "WCA",
    kind: "prompt",
    description: "Optional WCA API base URL (staging).",
    optional: true,
  },
] as const satisfies readonly EnvSetupSpec[]

export const STANDALONE_EMAIL_ENV_SETUP = [
  {
    key: "RESEND_API_KEY",
    group: "Email",
    kind: "prompt",
    description: "Resend API key for sponsor OTP delivery.",
    sensitive: true,
  },
  {
    key: "SPONSOR_EMAIL_FROM",
    group: "Email",
    kind: "prompt",
    description: "From address for sponsorship emails.",
    defaultValue: "Sponsorship Test <sponsorship@example.org>",
  },
  {
    key: "SPONSOR_FINANCE_EMAILS",
    group: "Email",
    kind: "prompt",
    description: "Comma-separated recipients for closure invoices.",
    defaultValue: "finance@example.org",
  },
  {
    key: "SPONSOR_SUPPORT_EMAIL",
    group: "Email",
    kind: "prompt",
    description: "Reply/help address used in lifecycle emails.",
    defaultValue: "support@example.org",
  },
] as const satisfies readonly EnvSetupSpec[]

export const STANDALONE_APP_SECRET_ENV_SETUP = [
  {
    key: "SPONSOR_BETTER_AUTH_SECRET",
    group: "App secrets",
    kind: "generated",
    description: "Better Auth secret for sponsor portal sessions.",
    sensitive: true,
  },
  {
    key: "ORGANISATION_NAME",
    group: "App secrets",
    kind: "prompt",
    description: "Public product name for standalone deployments.",
    defaultValue: "Example Organisation",
  },
] as const satisfies readonly EnvSetupSpec[]

export const STANDALONE_REQUIRED_ENV_SETUP = [
  ...STANDALONE_APP_SECRET_ENV_SETUP,
  ...STANDALONE_URL_ENV_SETUP,
  ...STANDALONE_AUTH_ENV_SETUP,
  ...STANDALONE_SERVICE_WCA_ENV_SETUP,
  ...STANDALONE_EMAIL_ENV_SETUP,
] as const satisfies readonly EnvSetupSpec[]

function isRequiredSpec(spec: EnvSetupSpec): boolean {
  return spec.optional !== true
}

export const STANDALONE_REQUIRED_ENV_KEYS = [
  ...new Set(
    STANDALONE_REQUIRED_ENV_SETUP.filter(isRequiredSpec).map((spec) => spec.key)
  ),
]
