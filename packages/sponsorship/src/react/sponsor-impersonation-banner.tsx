import { makeFunctionReference } from "convex/server"
import { useQuery } from "convex/react"
import { formatDistanceToNow } from "date-fns"
import { LogOut, ShieldAlert } from "lucide-react"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@si/ui/alert"
import { Button } from "@si/ui/button"

const currentImpersonation = makeFunctionReference<
  "query",
  { sessionToken: string },
  { actorName: string; expiresAt: number } | null
>("sponsorship/impersonation:current")

export function SponsorImpersonationBanner({
  sessionToken,
  onEnd,
}: {
  sessionToken: string
  onEnd: () => void
}) {
  const impersonation = useQuery(currentImpersonation, { sessionToken })
  if (impersonation === undefined || impersonation === null) return null

  const expiresLabel = formatDistanceToNow(new Date(impersonation.expiresAt), {
    addSuffix: true,
  })

  return (
    <Alert variant="destructive">
      <ShieldAlert />
      <AlertTitle>Impersonating</AlertTitle>
      <AlertDescription>
        As requested by {impersonation.actorName}. Expires {expiresLabel}.
      </AlertDescription>
      <AlertAction>
        <Button type="button" size="sm" variant="destructive" onClick={onEnd}>
          <LogOut />
          End session
        </Button>
      </AlertAction>
    </Alert>
  )
}
