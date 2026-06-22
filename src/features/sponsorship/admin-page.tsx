import { useQuery } from "convex/react"
import { AbilityRouteGuard } from "@/features/auth"
import { Page, PAGE_CONTENT_PADDING } from "@/components/layout/page"
import { api } from "@/convex/_generated/api"
import { cn } from "@/lib/utils"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@si/ui/tabs"
import { AdminStatsPanel } from "@si/sponsorship/react/admin/admin-stats-panel"
import { AuctionTypesPanel } from "@si/sponsorship/react/admin/auction-types-panel"
import { AuctionsPanel } from "@si/sponsorship/react/admin/auctions-panel"
import { CompetitionOverridesPanel } from "@si/sponsorship/react/admin/competition-overrides-panel"
import { SponsorsPanel } from "@si/sponsorship/react/admin/sponsors-panel"

export function SponsorshipAdminPage() {
  return (
    <AbilityRouteGuard
      action="access"
      subject="SponsorPortalAdmin"
      deniedMessage="Directors or Finance Team access is required."
      loadingMessage="Loading sponsorship admin…"
    >
      <SponsorshipAdminContent />
    </AbilityRouteGuard>
  )
}

function SponsorshipAdminContent() {
  const competitions = useQuery(
    api.sponsorship.competitions.listAdminOptions,
    {}
  )

  return (
    <Page.Shell
      title="Sponsorship"
      contentClassName={cn(PAGE_CONTENT_PADDING, "flex flex-col gap-4")}
    >
      <AdminStatsPanel />
      <Tabs defaultValue="auctions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="auctions">Auctions</TabsTrigger>
          <TabsTrigger value="auctionTypes">Auction Types</TabsTrigger>
          <TabsTrigger value="sponsors">Sponsors</TabsTrigger>
          <TabsTrigger value="competitions">Competitions</TabsTrigger>
        </TabsList>
        <TabsContent value="auctions">
          <AuctionsPanel competitions={competitions} />
        </TabsContent>
        <TabsContent value="auctionTypes">
          <AuctionTypesPanel />
        </TabsContent>
        <TabsContent value="sponsors">
          <SponsorsPanel />
        </TabsContent>
        <TabsContent value="competitions">
          <CompetitionOverridesPanel competitions={competitions} />
        </TabsContent>
      </Tabs>
    </Page.Shell>
  )
}
