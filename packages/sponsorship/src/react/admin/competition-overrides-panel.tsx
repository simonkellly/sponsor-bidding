import { useQuery } from "convex/react"
import { Card, CardContent, CardHeader, CardTitle } from "@si/ui/card"
import {
  sponsorshipAdminApi,
  type SponsorshipAdminCompetitionOption,
} from "../../api/admin"
import { CompetitionSponsorshipControl } from "./competition-sponsorship-control"

export function CompetitionOverridesPanel({
  competitions,
}: {
  competitions: SponsorshipAdminCompetitionOption[] | undefined
}) {
  // Fetch the sponsor list and every competition's status once for the whole
  // panel, instead of letting each per-competition control subscribe to the
  // same full sponsor list and its own status independently.
  const sponsors = useQuery(sponsorshipAdminApi.listSponsors, {})
  const competitionKeys = competitions?.map((competition) => competition.key)
  const statuses = useQuery(
    sponsorshipAdminApi.getCompetitionSponsorshipStatuses,
    competitionKeys === undefined ? "skip" : { competitionKeys }
  )
  const statusByKey = new Map(
    (statuses ?? []).map((status) => [status.competitionKey, status])
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle>Competition sponsorship</CardTitle>
      </CardHeader>
      <CardContent>
        {competitions === undefined ? (
          "Loading…"
        ) : competitions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No competitions available.
          </p>
        ) : (
          <ul className="divide-y">
            {competitions.map((competition) => (
              <li
                key={competition.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">{competition.summary.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {competition.summary.startDate}
                  </p>
                </div>
                <CompetitionSponsorshipControl
                  competitionKey={competition.key}
                  competition={competition}
                  sponsors={sponsors}
                  status={statusByKey.get(competition.key)}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
