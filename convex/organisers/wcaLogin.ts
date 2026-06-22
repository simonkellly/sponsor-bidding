import {
  buildWcaAuthorizeUrl as buildSharedWcaAuthorizeUrl,
  exchangeWcaCodeForProfile as exchangeSharedWcaCodeForProfile,
} from "@si/sponsorship/wca"
import { env } from "@/convex/_generated/server"
import { ORGANISER_INVITE_PATH } from "@/convex/competitions/invites/validators"
import { resolveWcaBaseUrl } from "@/convex/deploymentContext"
import { hqSiteUrl } from "@/convex/urls"

const WCA_LOGIN_SCOPE = "public email"

function wcaLoginCredentials() {
  const clientId = env.AUTH_WCA_ID?.trim()
  const clientSecret = env.AUTH_WCA_SECRET?.trim()
  if (
    clientId === undefined ||
    clientId.length === 0 ||
    clientSecret === undefined ||
    clientSecret.length === 0
  ) {
    return null
  }
  return { clientId, clientSecret }
}

export function isWcaLoginConfigured() {
  return wcaLoginCredentials() !== null
}

function wcaLoginRedirectUri() {
  return hqSiteUrl(ORGANISER_INVITE_PATH)
}

export function buildWcaAuthorizeUrl(state: string) {
  const credentials = wcaLoginCredentials()
  if (credentials === null) {
    return null
  }
  return buildSharedWcaAuthorizeUrl({
    baseUrl: resolveWcaBaseUrl(),
    clientId: credentials.clientId,
    redirectUri: wcaLoginRedirectUri(),
    scope: WCA_LOGIN_SCOPE,
    state,
  })
}

export async function exchangeWcaCodeForProfile(code: string) {
  const credentials = wcaLoginCredentials()
  if (credentials === null) {
    return null
  }
  return await exchangeSharedWcaCodeForProfile({
    baseUrl: resolveWcaBaseUrl(),
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    redirectUri: wcaLoginRedirectUri(),
    code,
  })
}
