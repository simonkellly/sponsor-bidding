import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"

export function useSponsors(enabled = true) {
  const sponsors = useQuery(
    api.sponsorship.admin.listSponsors,
    enabled ? {} : "skip"
  )
  return {
    sponsors: sponsors ?? [],
    isLoading: enabled && sponsors === undefined,
  }
}
