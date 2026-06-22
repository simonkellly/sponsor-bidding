import {
  buildWcaAuthorizeUrl as buildSharedWcaAuthorizeUrl,
  exchangeWcaCodeForProfile,
} from "@si/sponsorship/wca"
import { env } from "./_generated/server"

const WCA_SCOPE = "public email"

function configured(value: string | undefined) {
  const trimmed = value?.trim()
  if (trimmed !== undefined && trimmed.length > 0) return trimmed
  return undefined
}

function baseUrl() {
  return (
    configured(env.WCA_BASE_URL?.replace(/\/$/, "")) ??
    "https://www.worldcubeassociation.org"
  )
}

function credentials() {
  const clientId = env.AUTH_WCA_ID.trim()
  const clientSecret = env.AUTH_WCA_SECRET.trim()
  if (clientId.length === 0 || clientSecret.length === 0) {
    return null
  }
  return { clientId, clientSecret }
}

function redirectUri(siteUrl: string) {
  return `${siteUrl}/auth/callback`
}

export function buildWcaAuthorizeUrl(state: string) {
  const auth = credentials()
  const siteUrl = configured(env.SITE_URL.replace(/\/$/, ""))
  if (auth === null || siteUrl === undefined) return null
  return buildSharedWcaAuthorizeUrl({
    baseUrl: baseUrl(),
    clientId: auth.clientId,
    redirectUri: redirectUri(siteUrl),
    scope: WCA_SCOPE,
    state,
  })
}

export async function exchangeWcaCode(code: string) {
  const auth = credentials()
  const siteUrl = configured(env.SITE_URL.replace(/\/$/, ""))
  if (auth === null || siteUrl === undefined) return null
  return await exchangeWcaCodeForProfile({
    baseUrl: baseUrl(),
    clientId: auth.clientId,
    clientSecret: auth.clientSecret,
    redirectUri: redirectUri(siteUrl),
    code,
  })
}
