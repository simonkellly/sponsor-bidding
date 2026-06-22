import { crossDomainClient } from "@convex-dev/better-auth/client/plugins"
import { emailOTPClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"
import { useEffect, useState } from "react"
import { portalConfig } from "./config"

export const sponsorAuthClient = createAuthClient({
  baseURL: portalConfig.convexSiteUrl,
  basePath: "/api/sponsor-auth",
  plugins: [
    emailOTPClient(),
    crossDomainClient({ storagePrefix: "sponsor-auth" }),
  ],
})

const IMPERSONATION_TOKEN_KEY = "si:sponsor-impersonation-session-token"
const IMPERSONATION_EVENT = "si:sponsor-impersonation-session-change"

function readImpersonationToken(): string | null {
  return window.sessionStorage.getItem(IMPERSONATION_TOKEN_KEY)
}

export function storeImpersonationToken(token: string): void {
  window.sessionStorage.setItem(IMPERSONATION_TOKEN_KEY, token)
  window.dispatchEvent(new Event(IMPERSONATION_EVENT))
}

export function clearImpersonationToken(): void {
  window.sessionStorage.removeItem(IMPERSONATION_TOKEN_KEY)
  window.dispatchEvent(new Event(IMPERSONATION_EVENT))
}

export function useSponsorSession() {
  const session = sponsorAuthClient.useSession()
  const [impersonationToken, setImpersonationToken] = useState(
    readImpersonationToken
  )
  useEffect(() => {
    const update = () => {
      setImpersonationToken(readImpersonationToken())
    }
    window.addEventListener(IMPERSONATION_EVENT, update)
    window.addEventListener("storage", update)
    return () => {
      window.removeEventListener(IMPERSONATION_EVENT, update)
      window.removeEventListener("storage", update)
    }
  }, [])
  return {
    isPending: impersonationToken === null && session.isPending,
    sessionToken: impersonationToken ?? session.data?.session.token ?? null,
    isImpersonating: impersonationToken !== null,
  }
}
