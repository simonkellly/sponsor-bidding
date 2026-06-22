import type { Infer } from "convex/values"
import type { competitionSnapshot } from "@si/sponsorship/component/validators"
import type { Doc } from "@/convex/_generated/dataModel"
import { competitionStartEnd } from "@/convex/competitions/dates"

export type CompetitionSnapshot = Infer<typeof competitionSnapshot>
export type CompetitionSummary = CompetitionSnapshot["summary"]

export function competitionKeyForId(competitionId: string): string {
  return competitionId
}

export function buildHostCompetitionSummary(
  competition: Pick<Doc<"competitions">, "name" | "compDates">
): CompetitionSummary {
  const { compStart, compEnd } = competitionStartEnd(competition)
  return {
    name: competition.name,
    address: "",
    startDate: compStart,
    endDate: compEnd,
    eventIds: [],
  }
}

export function buildHostSnapshot(
  competition: Pick<Doc<"competitions">, "name" | "compDates">
): CompetitionSnapshot {
  return {
    summary: buildHostCompetitionSummary(competition),
    source: "host",
    fetchedAt: Date.now(),
  }
}
