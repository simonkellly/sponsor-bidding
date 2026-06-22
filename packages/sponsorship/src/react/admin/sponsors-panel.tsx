import {
  sponsorshipAdminApi,
  type SponsorshipAdminSponsor,
} from "../../api/admin"
import { useMutation, useQuery } from "convex/react"
import { useState, type SubmitEvent } from "react"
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
import { SponsorContactsCard } from "./sponsor-contacts-card"

function SponsorEditForm({
  sponsor,
  onSave,
}: {
  sponsor: SponsorshipAdminSponsor
  onSave: (patch: { name: string; email: string; avatarUrl: string }) => void
}) {
  const [name, setName] = useState(sponsor.name)
  const [email, setEmail] = useState(sponsor.email)
  const [avatarUrl, setAvatarUrl] = useState(sponsor.avatarUrl ?? "")
  return (
    <form
      className="grid gap-3 rounded-md border bg-muted/30 p-3 md:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({
          name: name.trim(),
          email: email.trim(),
          avatarUrl: avatarUrl.trim(),
        })
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={`edit-name-${sponsor.id}`}>Name</Label>
        <Input
          id={`edit-name-${sponsor.id}`}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          required
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`edit-email-${sponsor.id}`}>Email</Label>
        <Input
          id={`edit-email-${sponsor.id}`}
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
          }}
          required
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`edit-avatar-${sponsor.id}`}>Logo URL</Label>
        <Input
          id={`edit-avatar-${sponsor.id}`}
          type="url"
          placeholder="https://…"
          value={avatarUrl}
          onChange={(event) => {
            setAvatarUrl(event.target.value)
          }}
        />
      </div>
      <Button className="md:col-span-3" size="sm">
        Save changes
      </Button>
    </form>
  )
}

export function SponsorsPanel() {
  const sponsors = useQuery(sponsorshipAdminApi.listSponsors, {})
  const createSponsor = useMutation(sponsorshipAdminApi.createSponsor)
  const updateSponsor = useMutation(sponsorshipAdminApi.updateSponsor)
  const sendAccessEmail = useMutation(sponsorshipAdminApi.sendAccessEmail)
  const revokeSessions = useMutation(sponsorshipAdminApi.revokeSessions)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [avatarUrl, setAvatarUrl] = useState("")
  const [editingSponsorId, setEditingSponsorId] = useState<string | null>(null)
  const [selectedSponsorId, setSelectedSponsorId] = useState<string | null>(
    null
  )

  const perform = async (
    successMessage: string,
    fallbackMessage: string,
    action: () => Promise<object | null>
  ) => {
    try {
      await action()
      toast.success(successMessage)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : fallbackMessage)
    }
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    try {
      await createSponsor({
        name,
        email,
        ...(avatarUrl.trim().length > 0 ? { avatarUrl: avatarUrl.trim() } : {}),
      })
      setName("")
      setEmail("")
      setAvatarUrl("")
      toast.success("Sponsor created and portal account prepared.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create sponsor."
      )
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Add sponsor</CardTitle>
            <CardDescription>
              The email becomes the sponsor portal login.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={(event) => void submit(event)}
            >
              <div className="space-y-2">
                <Label htmlFor="sponsor-name">Name</Label>
                <Input
                  id="sponsor-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sponsor-email">Email</Label>
                <Input
                  id="sponsor-email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sponsor-avatar">Logo URL (optional)</Label>
                <Input
                  id="sponsor-avatar"
                  type="url"
                  placeholder="https://…"
                  value={avatarUrl}
                  onChange={(event) => {
                    setAvatarUrl(event.target.value)
                  }}
                />
              </div>
              <Button>Create sponsor</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sponsors</CardTitle>
            <CardDescription>
              {sponsors?.length ?? 0} configured
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sponsors === undefined ? (
              "Loading…"
            ) : sponsors.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sponsors yet.</p>
            ) : (
              <ul className="divide-y">
                {sponsors.map((sponsor) => (
                  <li key={sponsor.id} className="space-y-3 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {sponsor.avatarUrl !== undefined ? (
                          <img
                            src={sponsor.avatarUrl}
                            alt=""
                            className="size-9 shrink-0 rounded object-contain"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="font-medium">{sponsor.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {sponsor.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span className="text-sm">
                          {sponsor.active ? "Active" : "Disabled"}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingSponsorId(
                              editingSponsorId === sponsor.id
                                ? null
                                : sponsor.id
                            )
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedSponsorId(sponsor.id)
                          }}
                        >
                          Contacts
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void perform(
                              `Access email sent to ${sponsor.email}.`,
                              "Could not send access email.",
                              () => sendAccessEmail({ sponsorId: sponsor.id })
                            )
                          }
                        >
                          Send access
                        </Button>
                        {sponsor.authUserId !== undefined ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void perform(
                                "Sponsor sessions revoked.",
                                "Could not revoke sponsor sessions.",
                                () => revokeSessions({ sponsorId: sponsor.id })
                              )
                            }
                          >
                            Revoke sessions
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant={sponsor.active ? "destructive" : "outline"}
                          onClick={() =>
                            void perform(
                              sponsor.active
                                ? "Sponsor disabled."
                                : "Sponsor restored.",
                              "Could not update sponsor.",
                              () =>
                                updateSponsor({
                                  sponsorId: sponsor.id,
                                  active: !sponsor.active,
                                })
                            )
                          }
                        >
                          {sponsor.active ? "Disable" : "Restore"}
                        </Button>
                      </div>
                    </div>
                    {editingSponsorId === sponsor.id ? (
                      <SponsorEditForm
                        sponsor={sponsor}
                        onSave={(patch) =>
                          void perform(
                            "Sponsor updated.",
                            "Could not update sponsor.",
                            async () => {
                              await updateSponsor({
                                sponsorId: sponsor.id,
                                ...patch,
                              })
                              setEditingSponsorId(null)
                              return null
                            }
                          )
                        }
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      {selectedSponsorId === null ? null : (
        <SponsorContactsCard sponsorId={selectedSponsorId} />
      )}
    </div>
  )
}
