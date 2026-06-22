import { useAuthActions } from "@convex-dev/auth/react"
import { useQuery } from "convex/react"
import { useEffect, useState } from "react"
import { api } from "../convex/_generated/api"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"

export function LoginPage() {
  const [oauthState] = useState(() => crypto.randomUUID())
  const authorizeUrl = useQuery(api.admins.wcaAuthorizeUrl, {
    state: oauthState,
  })
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Administrator sign in</CardTitle>
          <CardDescription>
            Use an approved World Cube Association account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            disabled={authorizeUrl === undefined || authorizeUrl === null}
            onClick={() => {
              if (typeof authorizeUrl === "string") {
                window.sessionStorage.setItem(
                  "standalone-sponsor:wca-oauth-state",
                  oauthState
                )
                window.location.assign(authorizeUrl)
              }
            }}
          >
            Sign in with WCA
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}

export function AuthCallbackPage() {
  const { signIn } = useAuthActions()
  const [signInError, setSignInError] = useState<string | null>(null)
  const search = new URLSearchParams(window.location.search)
  const code = search.get("code")
  const returnedState = search.get("state")
  const oauthError = search.get("error")
  const expectedState = window.sessionStorage.getItem(
    "standalone-sponsor:wca-oauth-state"
  )
  const stateIsValid = returnedState !== null && returnedState === expectedState
  useEffect(() => {
    if (code === null || code.length === 0) return
    if (!stateIsValid) return
    window.sessionStorage.removeItem("standalone-sponsor:wca-oauth-state")
    void signIn("wca", { code })
      .then((result) => {
        if (result.signingIn) {
          window.location.replace("/")
        } else {
          setSignInError("WCA sign in was not accepted.")
        }
      })
      .catch(() => {
        setSignInError("WCA sign in failed. Please try again.")
      })
  }, [code, signIn, stateIsValid])
  if (
    oauthError !== null ||
    code === null ||
    code.length === 0 ||
    !stateIsValid ||
    signInError !== null
  ) {
    return (
      <main className="flex min-h-svh items-center justify-center p-4 text-sm text-destructive">
        {signInError ??
          "WCA sign in was cancelled or could not be verified. Return to the login page and try again."}
      </main>
    )
  }
  return (
    <main className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
      Completing WCA sign in…
    </main>
  )
}
