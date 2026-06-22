function required(name: "VITE_CONVEX_SITE_URL" | "VITE_CONVEX_URL") {
  const value: string | undefined = import.meta.env[name]
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing ${name}.`)
  }
  return value
}

function configured(value: string | undefined, fallback: string) {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed.length === 0 ? fallback : trimmed
}

function optionalConfigured(value: string | undefined) {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed.length === 0 ? undefined : trimmed
}

export const portalConfig = {
  convexUrl: required("VITE_CONVEX_URL"),
  convexSiteUrl: required("VITE_CONVEX_SITE_URL"),
  organisationName: configured(
    import.meta.env.VITE_ORGANISATION_NAME,
    "Sponsor Portal"
  ),
  logoUrl: optionalConfigured(import.meta.env.VITE_ORGANISATION_LOGO_URL),
  supportEmail: configured(
    import.meta.env.VITE_SPONSOR_SUPPORT_EMAIL,
    "support@example.com"
  ),
} as const
