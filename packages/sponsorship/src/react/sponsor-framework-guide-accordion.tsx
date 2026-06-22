import { ChevronDown } from "lucide-react"
import { useState } from "react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@si/ui/collapsible"
import { cn } from "@si/ui/utils"
import {
  SPONSORSHIP_AUCTION_FRAMEWORKS,
  auctionFrameworkLabel,
  type SponsorshipAuctionFramework,
} from "../domain/auction-framework"
import { SponsorFrameworkGuideCard } from "./sponsor-framework-guide-card"

export function SponsorFrameworkGuideAccordion({
  defaultFramework = SPONSORSHIP_AUCTION_FRAMEWORKS[0],
}: {
  defaultFramework?: SponsorshipAuctionFramework
}) {
  const [openFramework, setOpenFramework] =
    useState<SponsorshipAuctionFramework>(defaultFramework)

  return (
    <div className="divide-y rounded-lg border">
      {SPONSORSHIP_AUCTION_FRAMEWORKS.map((framework) => {
        const isOpen = openFramework === framework
        return (
          <Collapsible
            key={framework}
            open={isOpen}
            onOpenChange={(open) => {
              if (open) setOpenFramework(framework)
            }}
          >
            <CollapsibleTrigger
              className={cn(
                "flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium transition-colors hover:bg-muted/50",
                isOpen && "bg-muted/30"
              )}
            >
              {auctionFrameworkLabel(framework)}
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  isOpen && "rotate-180"
                )}
                aria-hidden
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="px-4 pb-4">
              <SponsorFrameworkGuideCard framework={framework} embedded />
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}
