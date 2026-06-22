import { useAction, useMutation, useQuery } from "convex/react"
import { useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { api } from "../../convex/_generated/api"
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
import { CompetitionSponsorshipControl } from "@si/sponsorship/react/admin/competition-sponsorship-control"
import { sponsorshipAdminApi } from "@si/sponsorship/api/admin"

interface WcaCompetitionOption {
  id: string
  name: string
  city: string
  countryIso2: string
  startDate: string
  endDate: string
}

export function CompetitionsPanel() {
  const competitions = useQuery(api.competitions.list)
  const sponsors = useQuery(sponsorshipAdminApi.listSponsors, {})
  const competitionKeys = competitions?.map((competition) => competition.key)
  const sponsorshipStatuses = useQuery(
    sponsorshipAdminApi.getCompetitionSponsorshipStatuses,
    competitionKeys === undefined ? "skip" : { competitionKeys }
  )
  const statusByKey = new Map(
    (sponsorshipStatuses ?? []).map((status) => [status.competitionKey, status])
  )
  const createManual = useMutation(api.competitions.createManual)
  const createWca = useAction(api.competitions.createWca)
  const listMine = useAction(api.competitions.listMyWcaCompetitions)
  const searchWca = useAction(api.competitions.searchWcaCompetitions)
  const refreshWca = useAction(api.competitions.refreshWca)
  const [key, setKey] = useState("")
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [wcaId, setWcaId] = useState("")
  const [wcaSearch, setWcaSearch] = useState("")
  const [wcaOptions, setWcaOptions] = useState<WcaCompetitionOption[]>([])
  const [loadingWca, setLoadingWca] = useState(false)
  const manualSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    try {
      await createManual({
        key,
        summary: { name, address, startDate, endDate, eventIds: [] },
      })
      setKey("")
      setName("")
      toast.success("Manual competition created.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create competition."
      )
    }
  }
  const linkWcaCompetition = async (competitionId: string) => {
    try {
      await createWca({ wcaCompetitionId: competitionId })
      setWcaId("")
      toast.success("WCA competition linked.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not link competition."
      )
    }
  }
  const wcaSubmit = async (event: SubmitEvent) => {
    event.preventDefault()
    await linkWcaCompetition(wcaId)
  }
  const loadMyCompetitions = async () => {
    setLoadingWca(true)
    try {
      setWcaOptions(await listMine({}))
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not load WCA competitions."
      )
    } finally {
      setLoadingWca(false)
    }
  }
  const searchCompetitions = async (event: SubmitEvent) => {
    event.preventDefault()
    setLoadingWca(true)
    try {
      setWcaOptions(await searchWca({ query: wcaSearch }))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not search WCA."
      )
    } finally {
      setLoadingWca(false)
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Link WCA competition</CardTitle>
            <CardDescription>
              Fetch its public competition details by WCA ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(event) => void wcaSubmit(event)}
            >
              <Input
                aria-label="WCA competition ID"
                placeholder="ExampleOpen2026"
                value={wcaId}
                onChange={(event) => {
                  setWcaId(event.target.value)
                }}
                required
              />
              <Button>Link</Button>
            </form>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loadingWca}
                onClick={() => void loadMyCompetitions()}
              >
                My WCA competitions
              </Button>
              <form
                className="flex min-w-64 flex-1 gap-2"
                onSubmit={(event) => void searchCompetitions(event)}
              >
                <Input
                  aria-label="Search WCA competitions"
                  placeholder="Search WCA"
                  value={wcaSearch}
                  onChange={(event) => {
                    setWcaSearch(event.target.value)
                  }}
                />
                <Button variant="outline" disabled={loadingWca}>
                  Search
                </Button>
              </form>
            </div>
            {wcaOptions.length > 0 ? (
              <ul className="max-h-64 divide-y overflow-auto rounded-md border px-3">
                {wcaOptions.map((option) => (
                  <li
                    key={option.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {option.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {option.id} · {option.city}, {option.countryIso2}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void linkWcaCompetition(option.id)}
                    >
                      Link
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Manual competition</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => void manualSubmit(event)}
            >
              <div className="space-y-2">
                <Label htmlFor="competition-key">Key</Label>
                <Input
                  id="competition-key"
                  value={key}
                  onChange={(event) => {
                    setKey(event.target.value)
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="competition-name">Name</Label>
                <Input
                  id="competition-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                  }}
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="competition-address">Address</Label>
                <Input
                  id="competition-address"
                  value={address}
                  onChange={(event) => {
                    setAddress(event.target.value)
                  }}
                />
              </div>
              <Input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value)
                }}
                required
              />
              <Input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value)
                }}
                required
              />
              <Button className="sm:col-span-2">
                Create manual competition
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Competitions</CardTitle>
        </CardHeader>
        <CardContent>
          {!competitions ? (
            "Loading…"
          ) : (
            <ul className="divide-y">
              {competitions.map((competition) => (
                <li
                  key={competition.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium">{competition.summary.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {competition.key} · {competition.source}
                      {competition.lastSyncError === undefined
                        ? ""
                        : ` · Last refresh failed: ${competition.lastSyncError}`}
                    </p>
                  </div>
                  <CompetitionSponsorshipControl
                    competitionKey={competition.key}
                    competition={competition}
                    sponsors={sponsors}
                    status={statusByKey.get(competition.key)}
                  />
                  {competition.wcaCompetitionId === undefined ? null : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const wcaCompetitionId = competition.wcaCompetitionId
                        if (wcaCompetitionId === undefined) return
                        void refreshWca({
                          competitionId: competition.id,
                          wcaCompetitionId,
                        })
                      }}
                    >
                      Refresh
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
