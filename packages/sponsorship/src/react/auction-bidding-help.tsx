import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@si/ui/dialog"
import {
  SponsorFrameworkGuideCard,
  SponsorFrameworkGuideGrid,
} from "./sponsor-framework-guide-card"
import {
  auctionFrameworkLabel,
  type SponsorshipAuctionFramework,
} from "../domain/auction-framework"
import { SPONSORSHIP_BIDDING_HELP_TITLE } from "./sponsorship-ui"

export function AuctionBiddingHelpOverview() {
  return <SponsorFrameworkGuideGrid />
}

export function AuctionBiddingHelpDialog({
  framework,
  open,
  onOpenChange,
  title = SPONSORSHIP_BIDDING_HELP_TITLE,
}: {
  framework: SponsorshipAuctionFramework
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {auctionFrameworkLabel(framework)} rules for this auction.
          </DialogDescription>
        </DialogHeader>
        <SponsorFrameworkGuideCard framework={framework} embedded />
      </DialogContent>
    </Dialog>
  )
}
