import { sponsorshipAdminApi } from "../../api/admin"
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
import { Checkbox } from "@si/ui/checkbox"
import { Input } from "@si/ui/input"

/**
 * Manages the contacts for a single sponsor: creation, primary selection,
 * per-contact CC/portal/bidding permissions, access emails, session revocation
 * and archival. Self-contained so the sponsor list panel stays focused.
 */
export function SponsorContactsCard({ sponsorId }: { sponsorId: string }) {
  const contacts = useQuery(sponsorshipAdminApi.listContacts, { sponsorId })
  const createContact = useMutation(sponsorshipAdminApi.createContact)
  const updateContact = useMutation(sponsorshipAdminApi.updateContact)
  const setPrimaryContact = useMutation(sponsorshipAdminApi.setPrimaryContact)
  const sendContactAccessEmail = useMutation(
    sponsorshipAdminApi.sendContactAccessEmail
  )
  const revokeContactSessions = useMutation(
    sponsorshipAdminApi.revokeContactSessions
  )
  const [contactName, setContactName] = useState("")
  const [contactEmail, setContactEmail] = useState("")
  const [receivesCc, setReceivesCc] = useState(true)
  const [portalAccess, setPortalAccess] = useState(true)
  const [canBid, setCanBid] = useState(true)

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

  const toggleContactPermission = (
    contact: {
      id: string
      receivesCc: boolean
      portalAccess: boolean
      canBid: boolean
    },
    field: "receivesCc" | "portalAccess" | "canBid"
  ) =>
    void perform(
      "Contact permissions updated.",
      "Could not update contact permissions.",
      () => updateContact({ contactId: contact.id, [field]: !contact[field] })
    )

  const submitContact = async (event: SubmitEvent) => {
    event.preventDefault()
    try {
      await createContact({
        sponsorId,
        name: contactName,
        email: contactEmail,
        receivesCc,
        portalAccess,
        canBid,
      })
      setContactName("")
      setContactEmail("")
      toast.success("Sponsor contact created.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create contact."
      )
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sponsor contacts</CardTitle>
        <CardDescription>
          Add additional portal users and email recipients.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[22rem_1fr]">
        <form
          className="space-y-3"
          onSubmit={(event) => void submitContact(event)}
        >
          <Input
            aria-label="Contact name"
            placeholder="Contact name"
            value={contactName}
            onChange={(event) => {
              setContactName(event.target.value)
            }}
            required
          />
          <Input
            aria-label="Contact email"
            placeholder="contact@example.com"
            type="email"
            value={contactEmail}
            onChange={(event) => {
              setContactEmail(event.target.value)
            }}
            required
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={portalAccess}
              onCheckedChange={(checked) => {
                setPortalAccess(checked === true)
                if (checked !== true) setCanBid(false)
              }}
            />
            Portal access
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={canBid}
              disabled={!portalAccess}
              onCheckedChange={(checked) => {
                setCanBid(checked === true)
              }}
            />
            Can bid
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={receivesCc}
              onCheckedChange={(checked) => {
                setReceivesCc(checked === true)
              }}
            />
            Receive email copies
          </label>
          <Button>Add contact</Button>
        </form>
        {contacts === undefined ? (
          "Loading…"
        ) : contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No additional contacts.
          </p>
        ) : (
          <ul className="divide-y">
            {contacts.map((contact) => (
              <li
                key={contact.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">
                    {contact.name}
                    {contact.isPrimary ? " · Primary" : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {contact.email} ·{" "}
                    {contact.portalAccess ? "Portal" : "Email only"}
                    {contact.canBid ? " · Can bid" : ""}
                    {contact.receivesCc ? " · Receives copies" : ""}
                    {!contact.active ? " · Disabled" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={contact.portalAccess ? "default" : "outline"}
                    onClick={() => {
                      toggleContactPermission(contact, "portalAccess")
                    }}
                  >
                    Portal {contact.portalAccess ? "on" : "off"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={contact.canBid ? "default" : "outline"}
                    disabled={!contact.portalAccess}
                    onClick={() => {
                      toggleContactPermission(contact, "canBid")
                    }}
                  >
                    Bid {contact.canBid ? "on" : "off"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={contact.receivesCc ? "default" : "outline"}
                    onClick={() => {
                      toggleContactPermission(contact, "receivesCc")
                    }}
                  >
                    CC {contact.receivesCc ? "on" : "off"}
                  </Button>
                  {!contact.isPrimary ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void perform(
                          "Primary contact updated.",
                          "Could not update the primary contact.",
                          () => setPrimaryContact({ contactId: contact.id })
                        )
                      }
                    >
                      Make primary
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void perform(
                        `Access email sent to ${contact.email}.`,
                        "Could not send access email.",
                        () => sendContactAccessEmail({ contactId: contact.id })
                      )
                    }
                  >
                    Send access
                  </Button>
                  {contact.authUserId !== undefined ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void perform(
                          "Contact sessions revoked.",
                          "Could not revoke contact sessions.",
                          () => revokeContactSessions({ contactId: contact.id })
                        )
                      }
                    >
                      Revoke sessions
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant={contact.active ? "destructive" : "outline"}
                    onClick={() =>
                      void perform(
                        contact.active
                          ? "Contact disabled."
                          : "Contact restored.",
                        "Could not update contact.",
                        () =>
                          updateContact({
                            contactId: contact.id,
                            active: !contact.active,
                          })
                      )
                    }
                  >
                    {contact.active ? "Disable" : "Restore"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
