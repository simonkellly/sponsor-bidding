import {
  sponsorshipAdminApi,
  type SponsorshipAdminSponsor,
} from "../../api/admin"
import { useQuery } from "convex/react"

function money(cents: number | undefined, currency: string) {
  if (cents === undefined) return "—"
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(
    cents / 100
  )
}

/**
 * Read-only admin breakdown for a single auction: bid/event volume, the live
 * or settled outcome, and a per-invited-sponsor participation table. All values
 * come from the shared `getAuction` detail contract.
 */
export function AuctionDetailCard({
  auctionId,
  sponsors,
}: {
  auctionId: string
  sponsors: SponsorshipAdminSponsor[]
}) {
  const detail = useQuery(sponsorshipAdminApi.getAuction, { auctionId })
  if (detail === undefined) {
    return <p className="text-sm text-muted-foreground">Loading details…</p>
  }
  if (detail === null) {
    return <p className="text-sm text-muted-foreground">Auction not found.</p>
  }
  const { auction, intentCount, eventCount, sponsorOutcomes } = detail
  const currency = auction.currency
  const nameFor = (sponsorId: string) =>
    sponsors.find((sponsor) => sponsor.id === sponsorId)?.name ?? "Unknown"

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Bids</dt>
          <dd className="font-medium">{intentCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Events</dt>
          <dd className="font-medium">{eventCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {auction.state === "closed" ? "Settled at" : "Current price"}
          </dt>
          <dd className="font-medium">
            {money(
              auction.state === "closed"
                ? auction.settlementAmountCents
                : auction.currentPriceCents,
              currency
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {auction.state === "closed" ? "Winner" : "Leader"}
          </dt>
          <dd className="font-medium">
            {auction.state === "closed"
              ? auction.winnerSponsorId === undefined
                ? "No winner"
                : nameFor(auction.winnerSponsorId)
              : auction.currentLeaderSponsorId === undefined
                ? "—"
                : nameFor(auction.currentLeaderSponsorId)}
          </dd>
        </div>
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-xs text-muted-foreground uppercase">
            <tr>
              <th className="py-1 pr-3 font-medium">Sponsor</th>
              <th className="py-1 pr-3 font-medium">Invited</th>
              <th className="py-1 pr-3 font-medium">Bids (valid/total)</th>
              <th className="py-1 pr-3 font-medium">Latest bid</th>
              <th className="py-1 font-medium">Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sponsorOutcomes.map((outcome) => (
              <tr key={outcome.sponsorId}>
                <td className="py-1 pr-3">{nameFor(outcome.sponsorId)}</td>
                <td className="py-1 pr-3">
                  {outcome.isInvited ? "Yes" : "No"}
                </td>
                <td className="py-1 pr-3">
                  {outcome.validBidCount}/{outcome.totalBidCount}
                </td>
                <td className="py-1 pr-3">
                  {money(outcome.latestValidBidCents, currency)}
                  {outcome.latestValidBidMode !== undefined
                    ? ` (${outcome.latestValidBidMode})`
                    : ""}
                </td>
                <td className="py-1">{outcome.isWinner ? "Winner" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
