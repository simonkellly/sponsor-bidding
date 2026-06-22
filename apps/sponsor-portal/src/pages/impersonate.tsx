import { makeFunctionReference } from "convex/server"
import { useMutation } from "convex/react"
import { useEffect, useRef, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@si/ui/card"
import { storeImpersonationToken } from "../auth"
import { navigate } from "../navigation-state"

const redeemToken = makeFunctionReference<
  "mutation",
  { token: string },
  { sessionToken: string }
>("sponsorship/impersonation:redeemToken")

export function ImpersonatePage() {
  const redeem = useMutation(redeemToken)
  const started = useRef(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const token = new URLSearchParams(window.location.search).get("token")
    if (token === null || token.length === 0) {
      setError("Impersonation link is missing a token.")
      return
    }
    const openSession = async () => {
      try {
        const result = await redeem({ token })
        storeImpersonationToken(result.sessionToken)
        navigate("/auctions", true)
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Impersonation link is invalid or expired."
        )
      }
    }
    void openSession()
  }, [redeem])

  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Sponsor impersonation</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {error ?? "Opening impersonated session…"}
        </CardContent>
      </Card>
    </main>
  )
}
