import { sponsorshipAdminApi } from "../../api/admin"
import { useQuery } from "convex/react"
import { StatCard } from "../stat-card"

/**
 * At-a-glance sponsorship dashboard: sponsor and auction volumes derived from
 * the shared admin queries, so both hosts get the same summary header.
 */
export function AdminStatsPanel() {
  const sponsors = useQuery(sponsorshipAdminApi.listSponsors, {})
  const auctions = useQuery(sponsorshipAdminApi.listAuctions, {})

  const activeSponsors = sponsors?.filter((sponsor) => sponsor.active).length
  const liveAuctions = auctions?.filter(
    (auction) => auction.state === "active"
  ).length
  const pendingAuctions = auctions?.filter(
    (auction) => auction.state === "draft" || auction.state === "scheduled"
  ).length
  const closedAuctions = auctions?.filter(
    (auction) => auction.state === "closed"
  ).length
  const show = (value: number | undefined): string => (value ?? "—").toString()

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        label="Active sponsors"
        value={show(activeSponsors)}
        description={`${show(sponsors?.length)} total`}
      />
      <StatCard
        label="Live auctions"
        value={show(liveAuctions)}
        description="Currently accepting bids"
        emphasis={liveAuctions !== undefined && liveAuctions > 0}
      />
      <StatCard
        label="Draft & scheduled"
        value={show(pendingAuctions)}
        description="Not yet open"
      />
      <StatCard
        label="Closed auctions"
        value={show(closedAuctions)}
        description="Settled outcomes"
      />
    </div>
  )
}
