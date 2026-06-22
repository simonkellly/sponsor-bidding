import { SponsorFrameworkGuideAccordion } from "@si/sponsorship/react/sponsor-framework-guide-accordion"
import { ProxyBidIncrementTable } from "@si/sponsorship/react/proxy-bid-increment-table"
import {
  SPONSOR_AUCTIONS_OVERVIEW,
  SPONSOR_BIDDING_NOTICE,
  SPONSOR_CLOSING_AND_RESULTS,
  SPONSOR_MINIMUM_BIDS,
  SPONSOR_TEAM_EMAIL,
} from "@si/sponsorship/react/sponsor-guide"
import { PortalPageShell, SponsorPageHeader } from "../portal-page-shell"
import { SponsorPageLoading } from "@si/sponsorship/react/sponsor-ui"
import { SPONSOR_GUIDE_PAGE_TITLE } from "@si/sponsorship/react/sponsorship-ui"
import { AlertTriangle, ArrowLeft, LogIn, LogOut, Mail } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@si/ui/alert"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import { AppLink } from "../navigation"
import { ThemeToggle } from "../theme-toggle"
import { usePortalSignOut } from "../use-portal-sign-out"

export function GuidePage({
  signedIn,
  authPending = false,
}: {
  signedIn: boolean
  authPending?: boolean
}) {
  const onLogout = usePortalSignOut()

  if (authPending) {
    return <SponsorPageLoading />
  }

  const backHref = signedIn ? "/auctions" : "/login"
  const backLabel = signedIn ? "Back to auctions" : "Back to sign in"

  return (
    <PortalPageShell maxWidthClassName="max-w-3xl">
      <SponsorPageHeader
        title={SPONSOR_GUIDE_PAGE_TITLE}
        subtitle="Auction formats, bidding rules, and sponsorship policy"
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <AppLink href={backHref}>
                <ArrowLeft className="size-4" />
                {backLabel}
              </AppLink>
            </Button>
            <ThemeToggle />
            {signedIn ? (
              <Button variant="outline" onClick={() => void onLogout()}>
                <LogOut className="size-4" />
                Log out
              </Button>
            ) : (
              <Button asChild variant="outline">
                <AppLink href="/login">
                  <LogIn className="size-4" />
                  Sign in
                </AppLink>
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{SPONSOR_AUCTIONS_OVERVIEW.title}</CardTitle>
          <CardDescription>{SPONSOR_AUCTIONS_OVERVIEW.body}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-muted-foreground">
          <p>{SPONSOR_AUCTIONS_OVERVIEW.detail}</p>
          <div>
            <p>{SPONSOR_AUCTIONS_OVERVIEW.formatsIntro}</p>
            <ul className="mt-2 list-disc pl-6">
              {SPONSOR_AUCTIONS_OVERVIEW.formatItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Auction formats</CardTitle>
        </CardHeader>
        <CardContent>
          <SponsorFrameworkGuideAccordion />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{SPONSOR_MINIMUM_BIDS.title}</CardTitle>
          <CardDescription>
            {SPONSOR_MINIMUM_BIDS.sealedAndVickrey}
          </CardDescription>
        </CardHeader>
        <CardContent divided>
          <p className="text-muted-foreground">
            {SPONSOR_MINIMUM_BIDS.proxyIntro}
          </p>
          <ProxyBidIncrementTable />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{SPONSOR_CLOSING_AND_RESULTS.title}</CardTitle>
          <CardDescription>{SPONSOR_CLOSING_AND_RESULTS.body}</CardDescription>
        </CardHeader>
      </Card>

      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>{SPONSOR_BIDDING_NOTICE.title}</AlertTitle>
        <AlertDescription>
          {SPONSOR_BIDDING_NOTICE.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Contact</CardTitle>
          <CardDescription>
            Sponsor team email:{" "}
            <a
              className="text-foreground underline underline-offset-4"
              href={`mailto:${SPONSOR_TEAM_EMAIL}`}
            >
              {SPONSOR_TEAM_EMAIL}
            </a>
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild variant="outline">
            <a href={`mailto:${SPONSOR_TEAM_EMAIL}`}>
              <Mail className="size-4" />
              Email sponsorship team
            </a>
          </Button>
        </CardFooter>
      </Card>
    </PortalPageShell>
  )
}
