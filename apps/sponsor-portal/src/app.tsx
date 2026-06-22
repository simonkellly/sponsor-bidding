import { lazy, Suspense, useEffect, type ReactNode } from "react"
import { SponsorPageLoading } from "@si/sponsorship/react/sponsor-ui"
import { useSponsorSession } from "./auth"
import { LoadingPage } from "./layout"
import { navigate, usePathname } from "./navigation-state"
import { PortalPageShell } from "./portal-page-shell"
import { Button } from "@si/ui/button"

const AuctionDetailPage = lazy(() =>
  import("./pages/auction-detail").then(({ AuctionDetailPage }) => ({
    default: AuctionDetailPage,
  }))
)
const AuctionsPage = lazy(() =>
  import("./pages/auctions").then(({ AuctionsPage }) => ({
    default: AuctionsPage,
  }))
)
const GuidePage = lazy(() =>
  import("./pages/guide").then(({ GuidePage }) => ({ default: GuidePage }))
)
const ImpersonatePage = lazy(() =>
  import("./pages/impersonate").then(({ ImpersonatePage }) => ({
    default: ImpersonatePage,
  }))
)
const LoginPage = lazy(() =>
  import("./pages/login").then(({ LoginPage }) => ({ default: LoginPage }))
)
const SettingsPage = lazy(() =>
  import("./pages/settings").then(({ SettingsPage }) => ({
    default: SettingsPage,
  }))
)

function RouteFallback({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingPage />}>{children}</Suspense>
}

export function App() {
  const pathname = usePathname()
  const session = useSponsorSession()
  const isImpersonationCallback = pathname === "/sponsor/impersonate"
  const isPublic = pathname === "/login" || pathname === "/guide"

  useEffect(() => {
    if (
      !session.isPending &&
      session.sessionToken === null &&
      !isPublic &&
      !isImpersonationCallback
    ) {
      navigate("/login", true)
    }
  }, [
    isImpersonationCallback,
    isPublic,
    session.isPending,
    session.sessionToken,
  ])

  if (isImpersonationCallback) {
    return (
      <RouteFallback>
        <ImpersonatePage />
      </RouteFallback>
    )
  }
  if (pathname === "/login") {
    return (
      <RouteFallback>
        <LoginPage />
      </RouteFallback>
    )
  }
  if (pathname === "/guide") {
    return (
      <RouteFallback>
        <GuidePage
          signedIn={session.sessionToken !== null}
          authPending={session.isPending}
        />
      </RouteFallback>
    )
  }
  if (session.isPending) return <LoadingPage />
  if (session.sessionToken === null) return <SponsorPageLoading />

  const auctionMatch = /^\/auctions\/([^/]+)$/.exec(pathname)
  if (auctionMatch) {
    return (
      <RouteFallback>
        <AuctionDetailPage
          sessionToken={session.sessionToken}
          auctionId={decodeURIComponent(auctionMatch[1])}
        />
      </RouteFallback>
    )
  }
  if (pathname === "/settings") {
    return (
      <RouteFallback>
        <SettingsPage sessionToken={session.sessionToken} />
      </RouteFallback>
    )
  }
  if (pathname === "/" || pathname === "/auctions") {
    return (
      <RouteFallback>
        <AuctionsPage sessionToken={session.sessionToken} />
      </RouteFallback>
    )
  }
  return (
    <PortalPageShell>
      <div className="mx-auto max-w-lg space-y-4 py-16 text-center">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="text-3xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground">
          This sponsor portal page does not exist.
        </p>
        <Button
          type="button"
          onClick={() => {
            navigate("/auctions")
          }}
        >
          Return to auctions
        </Button>
      </div>
    </PortalPageShell>
  )
}
