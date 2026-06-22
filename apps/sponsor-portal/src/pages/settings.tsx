import { sponsorPortalApi } from "@si/sponsorship/api/portal"
import { PortalPageShell, SponsorPageHeader } from "../portal-page-shell"
import { SponsorPageLoading } from "@si/sponsorship/react/sponsor-ui"
import { useMutation, useQuery } from "convex/react"
import { ArrowLeft } from "lucide-react"
import { useEffect, useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import { Input } from "@si/ui/input"
import { Label } from "@si/ui/label"
import { AppLink } from "../navigation"

export function SettingsPage({ sessionToken }: { sessionToken: string }) {
  const profile = useQuery(sponsorPortalApi.auth.me, { sessionToken })
  const updateName = useMutation(sponsorPortalApi.auth.updateDisplayName)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (profile !== undefined && profile !== null) setName(profile.sponsor.name)
  }, [profile])
  if (profile === undefined) return <SponsorPageLoading />
  if (profile === null) {
    return (
      <PortalPageShell maxWidthClassName="max-w-2xl">
        <p className="text-muted-foreground">
          This sponsor profile is no longer available.
        </p>
      </PortalPageShell>
    )
  }

  const save = async (event: SubmitEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await updateName({ sessionToken, displayName: name })
      toast.success("Display name updated.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <PortalPageShell maxWidthClassName="max-w-2xl">
      <SponsorPageHeader
        title="Settings"
        subtitle="Manage your sponsor portal profile"
        actions={
          <Button asChild variant="outline" size="sm">
            <AppLink href="/auctions">
              <ArrowLeft className="size-4" />
              Back to auctions
            </AppLink>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            Manage the name shown in sponsorship activity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => void save(event)}>
            <div className="space-y-2">
              <Label htmlFor="name">Display name</Label>
              <Input
                id="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-email">Email</Label>
              <Input
                id="profile-email"
                value={profile.contact?.email ?? profile.sponsor.email}
                disabled
              />
            </div>
            <Button disabled={busy}>Save changes</Button>
          </form>
        </CardContent>
      </Card>
    </PortalPageShell>
  )
}
