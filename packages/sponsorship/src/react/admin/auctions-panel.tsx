import {
  sponsorshipAdminApi,
  type SponsorshipAdminCompetitionOption,
} from "../../api/admin"
import {
  EBAY_DE_EUR_INCREMENT_BRACKETS,
  type IncrementBracket,
} from "../../domain/bidding"
import type { SponsorshipAuctionFramework } from "../../domain/auction-framework"
import { useMutation, useQuery } from "convex/react"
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
import { Checkbox } from "@si/ui/checkbox"
import { Input } from "@si/ui/input"
import { Label } from "@si/ui/label"
import { AuctionEditForm } from "./auction-edit-form"
import { AuctionDetailCard } from "./auction-detail-card"

function isFramework(value: string): value is SponsorshipAuctionFramework {
  return (
    value === "first_sealed" || value === "vickrey" || value === "ebay_proxy"
  )
}

const FRAMEWORK_GUIDANCE: Record<SponsorshipAuctionFramework, string> = {
  ebay_proxy:
    "Proxy bidding: sponsors set a maximum; the system bids the minimum increment on their behalf. The visible price rises as rivals compete.",
  first_sealed:
    "First-price sealed bid: each sponsor submits one hidden bid; the highest bid wins and pays its own amount.",
  vickrey:
    "Vickrey sealed bid: each sponsor submits one hidden bid; the highest bid wins but pays the second-highest amount.",
}

export function AuctionsPanel({
  competitions,
  currency = "EUR",
  incrementBrackets = EBAY_DE_EUR_INCREMENT_BRACKETS,
}: {
  competitions: SponsorshipAdminCompetitionOption[] | undefined
  currency?: string
  incrementBrackets?: IncrementBracket[]
}) {
  const auctions = useQuery(sponsorshipAdminApi.listAuctions, {})
  const sponsors = useQuery(sponsorshipAdminApi.listSponsors, {})
  const createAuction = useMutation(sponsorshipAdminApi.createAuction)
  const publish = useMutation(sponsorshipAdminApi.publishAuction)
  const close = useMutation(sponsorshipAdminApi.closeAuction)
  const [competitionId, setCompetitionId] = useState("")
  const [framework, setFramework] =
    useState<SponsorshipAuctionFramework>("ebay_proxy")
  const [price, setPrice] = useState("100")
  const [startsAt, setStartsAt] = useState("")
  const [endsAt, setEndsAt] = useState("")
  const [invited, setInvited] = useState<string[]>([])
  const [editingAuctionId, setEditingAuctionId] = useState<string | null>(null)
  const [detailAuctionId, setDetailAuctionId] = useState<string | null>(null)
  const [search, setSearch] = useState("")

  // Make the open auction (edit/detail) addressable via the URL hash so the
  // admin view is deep-linkable and survives a refresh. The hash is used rather
  // than the path/search so this stays router-agnostic across both hosts.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""))
    const auctionParam = params.get("auction")
    if (auctionParam === null) return
    if (params.get("mode") === "edit") setEditingAuctionId(auctionParam)
    else setDetailAuctionId(auctionParam)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""))
    if (editingAuctionId !== null) {
      params.set("auction", editingAuctionId)
      params.set("mode", "edit")
    } else if (detailAuctionId !== null) {
      params.set("auction", detailAuctionId)
      params.set("mode", "detail")
    } else {
      params.delete("auction")
      params.delete("mode")
    }
    const next = params.toString()
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}${next.length > 0 ? `#${next}` : ""}`
    )
  }, [editingAuctionId, detailAuctionId])
  const selectedCompetition = competitions?.find(
    (item) => item.id === competitionId
  )
  const query = search.trim().toLowerCase()
  const filteredAuctions =
    query.length === 0
      ? auctions
      : auctions?.filter((auction) =>
          [auction.competitionName, auction.framework, auction.state].some(
            (field) => field.toLowerCase().includes(query)
          )
        )

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (selectedCompetition === undefined) return
    try {
      await createAuction({
        competitionKey: selectedCompetition.key,
        framework,
        currency,
        proxyIncrementBrackets: incrementBrackets,
        startsAt: new Date(startsAt).getTime(),
        endsAt: new Date(endsAt).getTime(),
        antiSnipingWindowMs: 5 * 60_000,
        antiSnipingExtendMs: 5 * 60_000,
        startPriceCents: Math.round(Number(price) * 100),
        competitionSnapshot: {
          summary: selectedCompetition.summary,
          source: selectedCompetition.source,
          fetchedAt: Date.now(),
        },
        invitedSponsorIds: invited,
      })
      toast.success("Auction draft created.")
      setInvited([])
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create auction."
      )
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Create auction</CardTitle>
          <CardDescription>
            Money rules and competition details are snapshotted with the draft.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => void submit(event)}
          >
            <div className="space-y-2">
              <Label>Competition</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={competitionId}
                onChange={(event) => {
                  setCompetitionId(event.target.value)
                }}
                required
              >
                <option value="">Select…</option>
                {competitions?.map((competition) => (
                  <option key={competition.id} value={competition.id}>
                    {competition.summary.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Format</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={framework}
                onChange={(event) => {
                  if (isFramework(event.target.value)) {
                    setFramework(event.target.value)
                  }
                }}
              >
                <option value="ebay_proxy">Proxy bidding</option>
                <option value="first_sealed">First-price sealed</option>
                <option value="vickrey">Vickrey sealed</option>
              </select>
              <p className="text-xs text-muted-foreground">
                {FRAMEWORK_GUIDANCE[framework]}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="opening-price">Opening price ({currency})</Label>
              <Input
                id="opening-price"
                type="number"
                min="1"
                step="0.01"
                value={price}
                onChange={(event) => {
                  setPrice(event.target.value)
                }}
              />
            </div>
            <div />
            <div className="space-y-2">
              <Label htmlFor="starts-at">Starts</Label>
              <Input
                id="starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(event) => {
                  setStartsAt(event.target.value)
                }}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ends-at">Ends</Label>
              <Input
                id="ends-at"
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
              {sponsors?.map((sponsor) => (
                <label
                  key={sponsor.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    checked={invited.includes(sponsor.id)}
                    onCheckedChange={(checked) => {
                      setInvited((current) =>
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
            <Button className="md:col-span-2">Create draft</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Auctions</CardTitle>
          <CardDescription>
            <Input
              type="search"
              aria-label="Search auctions"
              placeholder="Search by competition, format or state…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
              }}
            />
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredAuctions === undefined ? (
            "Loading…"
          ) : filteredAuctions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {auctions !== undefined && auctions.length > 0 && query.length > 0
                ? "No auctions match your search."
                : "No auctions yet."}
            </p>
          ) : (
            <ul className="divide-y">
              {filteredAuctions.map((auction) => (
                <li key={auction.id} className="space-y-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{auction.competitionName}</p>
                      <p className="text-sm text-muted-foreground">
                        {auction.framework} · {auction.state}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {auction.state === "draft" ||
                      auction.state === "scheduled" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingAuctionId(auction.id)
                          }}
                        >
                          Edit
                        </Button>
                      ) : null}
                      {auction.state === "draft" ||
                      auction.state === "scheduled" ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            void publish({ auctionId: auction.id })
                          }
                        >
                          Publish
                        </Button>
                      ) : null}
                      {auction.state === "active" ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void close({ auctionId: auction.id })}
                        >
                          Close
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDetailAuctionId(
                            detailAuctionId === auction.id ? null : auction.id
                          )
                        }}
                      >
                        {detailAuctionId === auction.id
                          ? "Hide details"
                          : "Details"}
                      </Button>
                    </div>
                  </div>
                  {editingAuctionId === auction.id && sponsors !== undefined ? (
                    <AuctionEditForm
                      auction={auction}
                      sponsors={sponsors}
                      onDone={() => {
                        setEditingAuctionId(null)
                      }}
                    />
                  ) : null}
                  {detailAuctionId === auction.id && sponsors !== undefined ? (
                    <AuctionDetailCard
                      auctionId={auction.id}
                      sponsors={sponsors}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
