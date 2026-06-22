import { useEffect, useMemo, useState, type SubmitEvent } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { Button } from "@si/ui/button"
import { Checkbox } from "@si/ui/checkbox"
import { Input } from "@si/ui/input"
import { Label } from "@si/ui/label"
import {
  sponsorshipAdminApi,
  type SponsorshipAdminAuction,
  type SponsorshipAdminSponsor,
} from "../../api/admin"
import type { SponsorshipAuctionFramework } from "../../domain/auction-framework"
import {
  isAuctionEditDraftDirty,
  toLocalDateTimeInput,
} from "./auction-edit-draft"

function isFramework(value: string): value is SponsorshipAuctionFramework {
  return (
    value === "first_sealed" || value === "vickrey" || value === "ebay_proxy"
  )
}

export function AuctionEditForm({
  auction,
  sponsors,
  onDone,
}: {
  auction: SponsorshipAdminAuction
  sponsors: SponsorshipAdminSponsor[]
  onDone: () => void
}) {
  const updateAuction = useMutation(sponsorshipAdminApi.updateAuction)
  const removeAuction = useMutation(sponsorshipAdminApi.removeAuction)
  const [framework, setFramework] = useState(auction.framework)
  const [currency, setCurrency] = useState(auction.currency)
  const [price, setPrice] = useState(String(auction.startPriceCents / 100))
  const [startsAt, setStartsAt] = useState(
    toLocalDateTimeInput(auction.startsAt)
  )
  const [endsAt, setEndsAt] = useState(toLocalDateTimeInput(auction.endsAt))
  const [invitedSponsorIds, setInvitedSponsorIds] = useState(
    auction.invitedSponsorIds
  )
  const editable = auction.state === "draft" || auction.state === "scheduled"
  const dirty = useMemo(
    () =>
      isAuctionEditDraftDirty(
        { framework, currency, price, startsAt, endsAt, invitedSponsorIds },
        auction
      ),
    [auction, currency, endsAt, framework, invitedSponsorIds, price, startsAt]
  )

  useEffect(() => {
    if (!dirty) return
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener("beforeunload", warnBeforeUnload)
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload)
    }
  }, [dirty])

  const cancel = () => {
    if (
      !dirty ||
      window.confirm("Discard the unsaved changes to this auction?")
    ) {
      onDone()
    }
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    try {
      await updateAuction({
        auctionId: auction.id,
        framework,
        currency,
        startsAt: new Date(startsAt).getTime(),
        endsAt: new Date(endsAt).getTime(),
        startPriceCents: Math.round(Number(price) * 100),
        invitedSponsorIds,
      })
      toast.success("Auction updated.")
      onDone()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update auction."
      )
    }
  }

  const remove = async () => {
    if (!window.confirm("Delete this auction? This cannot be undone.")) return
    try {
      await removeAuction({ auctionId: auction.id })
      toast.success("Auction deleted.")
      onDone()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete auction."
      )
    }
  }

  if (!editable) {
    return (
      <p className="text-sm text-muted-foreground">
        Active and closed auctions are immutable.
      </p>
    )
  }

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(event) => void submit(event)}
    >
      <div className="space-y-2">
        <Label>Format</Label>
        <select
          className="h-9 w-full rounded-md border bg-background px-3 text-sm"
          value={framework}
          onChange={(event) => {
            if (isFramework(event.target.value))
              setFramework(event.target.value)
          }}
        >
          <option value="ebay_proxy">Proxy bidding</option>
          <option value="first_sealed">First-price sealed</option>
          <option value="vickrey">Vickrey sealed</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`auction-currency-${auction.id}`}>Currency</Label>
        <Input
          id={`auction-currency-${auction.id}`}
          maxLength={3}
          value={currency}
          onChange={(event) => {
            setCurrency(event.target.value.toUpperCase())
          }}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`auction-price-${auction.id}`}>Opening price</Label>
        <Input
          id={`auction-price-${auction.id}`}
          type="number"
          min="1"
          step="0.01"
          value={price}
          onChange={(event) => {
            setPrice(event.target.value)
          }}
          required
        />
      </div>
      <div />
      <div className="space-y-2">
        <Label htmlFor={`auction-start-${auction.id}`}>Starts</Label>
        <Input
          id={`auction-start-${auction.id}`}
          type="datetime-local"
          value={startsAt}
          onChange={(event) => {
            setStartsAt(event.target.value)
          }}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`auction-end-${auction.id}`}>Ends</Label>
        <Input
          id={`auction-end-${auction.id}`}
          type="datetime-local"
          value={endsAt}
          onChange={(event) => {
            setEndsAt(event.target.value)
          }}
          required
        />
      </div>
      <fieldset className="space-y-2 md:col-span-2">
        <legend className="text-sm font-medium">Invited sponsors</legend>
        {sponsors.map((sponsor) => (
          <label key={sponsor.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={invitedSponsorIds.includes(sponsor.id)}
              onCheckedChange={(checked) => {
                setInvitedSponsorIds((current) =>
                  checked === true
                    ? [...current, sponsor.id]
                    : current.filter((id) => id !== sponsor.id)
                )
              }}
            />
            {sponsor.name}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <Button>Save changes</Button>
        <Button type="button" variant="outline" onClick={cancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={() => void remove()}
        >
          Delete auction
        </Button>
      </div>
    </form>
  )
}
