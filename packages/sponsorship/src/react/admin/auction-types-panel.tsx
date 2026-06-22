import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import { SponsorFrameworkGuideGrid } from "../sponsor-framework-guide-card"
import { SPONSOR_AUCTIONS_OVERVIEW } from "../sponsor-guide"

export function AuctionTypesPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Auction Types</CardTitle>
        <CardDescription>
          {SPONSOR_AUCTIONS_OVERVIEW.formatsIntro} Sponsors see the same
          guidance in the sponsor portal information page.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SponsorFrameworkGuideGrid />
      </CardContent>
    </Card>
  )
}
