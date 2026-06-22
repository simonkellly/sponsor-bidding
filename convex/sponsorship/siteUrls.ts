import { env } from "@/convex/_generated/server"
import { resolveHqSiteBaseUrl } from "@/convex/urls"

const DEFAULT_SPONSORSHIP_SENDER_ADDRESS = "sponsorship@speedcubingireland.com"

function trimTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value
}

function configuredSponsorSiteUrl(
  source: { readonly SPONSOR_SITE_URL?: string } = env
): string | undefined {
  const value = source.SPONSOR_SITE_URL?.trim()
  return value === undefined || value.length === 0 ? undefined : value
}

export function resolveSponsorPortalBaseUrl(): string {
  const configured = configuredSponsorSiteUrl()
  if (configured === undefined) {
    throw new Error(
      "Missing SPONSOR_SITE_URL in the Convex deployment environment."
    )
  }
  return trimTrailingSlash(configured)
}

export function resolveSponsorPortalBaseUrlForAuth(): string {
  return trimTrailingSlash(
    configuredSponsorSiteUrl() ?? "http://localhost:5174"
  )
}

export function resolveSponsorPortalOriginForAuth(): string {
  return new URL(resolveSponsorPortalBaseUrlForAuth()).origin
}

export function sponsorPortalLoginUrl(): string {
  return `${resolveSponsorPortalBaseUrl()}/login`
}

export function sponsorPortalAuctionUrl(auctionId: string): string {
  return `${resolveSponsorPortalBaseUrl()}/auctions/${auctionId}`
}

export function sponsorPortalAuctionsIndexUrl(): string {
  return `${resolveSponsorPortalBaseUrl()}/auctions`
}

export function sponsorPortalGuideUrl(): string {
  return `${resolveSponsorPortalBaseUrl()}/guide`
}

export function sponsorshipAdminPageUrl(): string {
  return `${resolveHqSiteBaseUrl()}/plugins/sponsorship`
}

export function getSponsorshipSenderAddress(
  source: { SPONSORSHIP_EMAIL_SENDER_ADDRESS?: string | undefined } = env
): string {
  const configured = source.SPONSORSHIP_EMAIL_SENDER_ADDRESS?.trim()
  if (configured !== undefined && configured.length > 0) {
    return configured
  }
  return DEFAULT_SPONSORSHIP_SENDER_ADDRESS
}
