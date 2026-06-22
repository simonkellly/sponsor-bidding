import { makeFunctionReference } from "convex/server"
import { useMutation } from "convex/react"
import {
  clearImpersonationToken,
  sponsorAuthClient,
  useSponsorSession,
} from "./auth"
import { navigate } from "./navigation-state"

const endImpersonation = makeFunctionReference<
  "mutation",
  { sessionToken: string },
  null
>("sponsorship/impersonation:end")

export function usePortalSignOut() {
  const session = useSponsorSession()
  const end = useMutation(endImpersonation)
  return async () => {
    if (session.isImpersonating && session.sessionToken !== null) {
      await end({ sessionToken: session.sessionToken })
      clearImpersonationToken()
    } else {
      await sponsorAuthClient.signOut()
    }
    navigate("/login", true)
  }
}
