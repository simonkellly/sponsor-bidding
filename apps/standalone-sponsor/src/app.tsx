import { useAuthActions } from "@convex-dev/auth/react"
import { useConvexAuth, useQuery } from "convex/react"
import { LogOut } from "lucide-react"
import { api } from "../convex/_generated/api"
import { Button } from "@si/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@si/ui/tabs"
import { config } from "./config"
import { LoginPage, AuthCallbackPage } from "./login"
import { AdministratorsPanel } from "./admin/administrators"
import { AuctionsPanel } from "./admin/auctions"
import { CompetitionsPanel } from "./admin/competitions"
import { AdminStatsPanel } from "@si/sponsorship/react/admin/admin-stats-panel"
import { AuctionTypesPanel } from "@si/sponsorship/react/admin/auction-types-panel"
import { SponsorsPanel } from "@si/sponsorship/react/admin/sponsors-panel"

export function App() {
  const auth = useConvexAuth()
  const { signOut } = useAuthActions()
  const session = useQuery(api.admins.session)
  if (window.location.pathname === "/auth/callback") return <AuthCallbackPage />
  if (auth.isLoading || (auth.isAuthenticated && session === undefined))
    return (
      <main className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        Loading admin…
      </main>
    )
  if (!auth.isAuthenticated || session === null) return <LoginPage />
  return (
    <main className="min-h-svh bg-background px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {config.organisationName}
            </p>
            <h1 className="text-2xl font-semibold">
              Sponsorship administration
            </h1>
          </div>
          <Button variant="outline" onClick={() => void signOut()}>
            <LogOut /> Sign out
          </Button>
        </header>
        <AdminStatsPanel />
        <Tabs defaultValue="auctions">
          <TabsList>
            <TabsTrigger value="auctions">Auctions</TabsTrigger>
            <TabsTrigger value="auctionTypes">Auction Types</TabsTrigger>
            <TabsTrigger value="sponsors">Sponsors</TabsTrigger>
            <TabsTrigger value="competitions">Competitions</TabsTrigger>
            <TabsTrigger value="administrators">Administrators</TabsTrigger>
          </TabsList>
          <TabsContent value="auctions">
            <AuctionsPanel />
          </TabsContent>
          <TabsContent value="auctionTypes">
            <AuctionTypesPanel />
          </TabsContent>
          <TabsContent value="sponsors">
            <SponsorsPanel />
          </TabsContent>
          <TabsContent value="competitions">
            <CompetitionsPanel />
          </TabsContent>
          <TabsContent value="administrators">
            <AdministratorsPanel />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  )
}
