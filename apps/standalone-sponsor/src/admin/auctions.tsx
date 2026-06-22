import { AuctionsPanel as SharedAuctionsPanel } from "@si/sponsorship/react/admin/auctions-panel"
import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import { config } from "../config"

export function AuctionsPanel() {
  const competitions = useQuery(api.competitions.list)
  return (
    <SharedAuctionsPanel
      competitions={competitions}
      currency={config.currency}
      incrementBrackets={config.incrementBrackets}
    />
  )
}
