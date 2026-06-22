import {
  sponsorshipAdminApi,
  type CompetitionSponsorshipStatus,
  type SponsorshipAdminCompetitionOption,
  type SponsorshipAdminSponsor,
} from "../../api/admin"
import { useMutation } from "convex/react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@si/ui/button"

type ManualStatus = "not_offered" | "bidding" | "none" | "sponsor"

const MANUAL_STATUS_LABELS: Record<Exclude<ManualStatus, "sponsor">, string> = {
  not_offered: "Not offered",
  bidding: "Bidding",
  none: "No sponsor",
}

export function CompetitionSponsorshipControl({
  competitionKey,
  competition,
  sponsors,
  status: current,
}: {
  competitionKey: string
  competition: SponsorshipAdminCompetitionOption
  sponsors: SponsorshipAdminSponsor[] | undefined
  /** Resolved by the parent (batched) so each row needn't subscribe itself. */
  status: CompetitionSponsorshipStatus | undefined
}) {
  const setOverride = useMutation(
    sponsorshipAdminApi.setCompetitionSponsorshipOverride
  )
  const [sponsorId, setSponsorId] = useState("")

  const snapshot = () => ({
    summary: competition.summary,
    source: competition.source,
    fetchedAt: Date.now(),
  })

  const applyStatus = async (
    status: ManualStatus,
    successMessage: string,
    extra: { sponsorId?: string } = {}
  ) => {
    try {
      await setOverride({
        competitionKey,
        status,
        snapshot: snapshot(),
        ...extra,
      })
      toast.success(successMessage)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update sponsorship."
      )
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <span className="text-xs text-muted-foreground">
        {current === undefined
          ? "Loading status…"
          : current.status === "sponsor"
            ? (current.sponsorName ?? "Sponsored")
            : current.status.replace("_", " ")}
      </span>
      {(["not_offered", "bidding", "none"] as const).map((status) => (
        <Button
          key={status}
          type="button"
          size="sm"
          variant={current?.status === status ? "default" : "outline"}
          onClick={() =>
            void applyStatus(
              status,
              `Marked as ${MANUAL_STATUS_LABELS[status]}.`
            )
          }
        >
          {MANUAL_STATUS_LABELS[status]}
        </Button>
      ))}
      <select
        aria-label="Manual sponsor"
        className="h-8 max-w-48 rounded-md border bg-background px-2 text-xs"
        value={sponsorId}
        onChange={(event) => {
          setSponsorId(event.target.value)
        }}
      >
        <option value="">Assign sponsor…</option>
        {sponsors?.map((sponsor) => (
          <option key={sponsor.id} value={sponsor.id}>
            {sponsor.name}
          </option>
        ))}
      </select>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={sponsorId.length === 0}
        onClick={() =>
          void applyStatus("sponsor", "Manual sponsorship assigned.", {
            sponsorId,
          })
        }
      >
        Assign
      </Button>
      {current?.source === "manual" ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            void setOverride({ competitionKey, status: null }).then(() => {
              toast.success("Manual override cleared.")
            })
          }
        >
          Clear
        </Button>
      ) : null}
    </div>
  )
}
