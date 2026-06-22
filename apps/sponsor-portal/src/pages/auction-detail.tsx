import { sponsorPortalApi } from "@si/sponsorship/api/portal"
import {
  auctionFrameworkLabel,
  isProxyAuctionFramework,
  isSealedAuctionFramework,
} from "@si/sponsorship/domain/auction-framework"
import {
  formatAuctionCountdown,
  parseBidAmountCents,
  resolveDisplayedMaxBidEuros,
} from "@si/sponsorship/react/auction-bid-form"
import { AuctionBiddingHelpDialog } from "@si/sponsorship/react/auction-bidding-help"
import {
  AuctionBidActivityCard,
  AuctionBiddingActionCard,
  AuctionBiddingSummaryCard,
  AuctionProxyBiddingPanels,
  AuctionProxyHeroStatusCard,
  AuctionUnavailableCard,
} from "@si/sponsorship/react/auction-bidding-cards"
import { AuctionCompetitionSummaryPanel } from "@si/sponsorship/react/competition-summary-panel"
import { PortalPageShell, SponsorPageHeader } from "../portal-page-shell"
import { SponsorPageLoading } from "@si/sponsorship/react/sponsor-ui"
import {
  displayAuctionPriceCents,
  formatMoney,
  proxyDirectBidCopy,
  proxyMaxBidCopy,
  SPONSORSHIP_BIDDING_HELP_TITLE,
  sponsorshipStateBadgeVariant,
  sponsorshipStateLabel,
} from "@si/sponsorship/react/sponsorship-ui"
import { toSponsorBidErrorMessage } from "@si/sponsorship/react/convex-errors"
import { makeFunctionReference } from "convex/server"
import { useAction, useMutation, useQuery } from "convex/react"
import { ArrowLeft, ArrowUpRight, Info, ShieldCheck } from "lucide-react"
import { useEffect, useRef, useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@si/ui/alert"
import { Button } from "@si/ui/button"
import { formatDateTime } from "@si/ui/date-format"
import { AppLink } from "../navigation"
import { navigate } from "../navigation-state"
import { useRetainedQueryResult } from "@si/ui/use-retained-query-result"

export function AuctionDetailPage({
  sessionToken,
  auctionId,
}: {
  sessionToken: string
  auctionId: string
}) {
  const [amountEuros, setAmountEuros] = useState("")
  const [isBiddingHelpOpen, setIsBiddingHelpOpen] = useState(false)
  const [isSubmittingBid, setIsSubmittingBid] = useState(false)
  const [isSubmittingMaxBid, setIsSubmittingMaxBid] = useState(false)
  const [pendingBidCents, setPendingBidCents] = useState<number | null>(null)
  const [pendingMaxBidCents, setPendingMaxBidCents] = useState<number | null>(
    null
  )
  const [now, setNow] = useState(() => Date.now())
  const refreshedSummaryAuctionIdRef = useRef<string | null>(null)
  const [maxAmountEurosOverride, setMaxAmountEurosOverride] = useState<
    string | null
  >(null)
  const [maxAmountEurosAuctionId, setMaxAmountEurosAuctionId] = useState<
    string | null
  >(null)
  const placeBid = useMutation(sponsorPortalApi.portal.placeBid)
  const setMaxBid = useMutation(sponsorPortalApi.portal.setMaxBid)
  const refreshCompetitionSnapshot = useAction(
    makeFunctionReference<
      "action",
      { auctionId: string; sessionToken?: string },
      { status: string; message: string }
    >("sponsorship/competitions:refreshCompetitionSnapshot")
  )

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => {
      window.clearInterval(intervalId)
    }
  }, [])

  const dataResult = useQuery(sponsorPortalApi.portal.getAuction, {
    sessionToken,
    auctionId,
  })
  const dataState = useRetainedQueryResult(
    dataResult,
    `${sessionToken}:${auctionId}`
  )
  const queryData = dataState.data
  const currentAuctionId =
    queryData !== undefined && queryData !== null ? queryData.auction.id : null
  const maxAmountEuros = resolveDisplayedMaxBidEuros({
    override: maxAmountEurosOverride,
    overrideAuctionId: maxAmountEurosAuctionId,
    currentAuctionId,
    serverMaxBidCents: queryData?.myMaxBidCents,
    isProxyAuction:
      queryData !== undefined &&
      queryData !== null &&
      isProxyAuctionFramework(queryData.auction.framework),
  })
  const setMaxAmountEurosSynced = (value: string) => {
    setMaxAmountEurosOverride(value)
    setMaxAmountEurosAuctionId(currentAuctionId)
  }

  useEffect(() => {
    if (queryData === undefined || queryData === null) {
      return
    }
    if (queryData.auction.competitionSummarySource === "wca") {
      return
    }
    const auctionIdToRefresh = queryData.auction.id
    if (refreshedSummaryAuctionIdRef.current === auctionIdToRefresh) return
    refreshedSummaryAuctionIdRef.current = auctionIdToRefresh
    void refreshCompetitionSnapshot({
      auctionId: queryData.auction.id,
      sessionToken,
    })
  }, [queryData, refreshCompetitionSnapshot, sessionToken])

  useEffect(() => {
    if (dataState.data === null) {
      navigate("/auctions", true)
    }
  }, [dataState.data])

  if (dataState.isLoading) {
    return <SponsorPageLoading />
  }
  const data = dataState.data
  if (data === null) {
    return null
  }

  const { auction } = data
  const formatEuro = (cents: number) => formatMoney(cents, auction.currency)
  const isProxyAuction = isProxyAuctionFramework(auction.framework)
  const minimumNextBidCents = auction.minimumNextBidCents
  const minimumNextBidEuros = (minimumNextBidCents / 100).toFixed(2)
  const minimumBidCents = isProxyAuction
    ? minimumNextBidCents
    : auction.startPriceCents
  const minimumBidEuros = (minimumBidCents / 100).toFixed(2)

  const requestSubmitBid = (event: SubmitEvent) => {
    event.preventDefault()
    const result = parseBidAmountCents(amountEuros, minimumBidCents)
    switch (result.status) {
      case "empty":
        toast.error("Enter a bid amount.")
        return
      case "invalid":
        toast.error("Enter a valid bid amount.")
        return
      case "below_minimum":
        toast.error(`Bid must be at least ${formatEuro(result.minimumCents)}.`)
        return
      case "ok":
        setPendingBidCents(result.cents)
    }
  }

  const submitBid = async () => {
    if (pendingBidCents === null) return
    setIsSubmittingBid(true)
    try {
      await placeBid({
        sessionToken,
        auctionId,
        amountCents: pendingBidCents,
      })
      toast.success(isProxyAuction ? "Bid submitted." : "Sealed bid submitted.")
      setAmountEuros("")
      setPendingBidCents(null)
    } catch (caught) {
      toast.error(toSponsorBidErrorMessage(caught))
    } finally {
      setIsSubmittingBid(false)
    }
  }

  const requestSubmitMaxBid = (event: SubmitEvent) => {
    event.preventDefault()
    if (!isProxyAuction) {
      toast.error("Max bids are only available for Proxy Bidding auctions.")
      return
    }
    const result = parseBidAmountCents(maxAmountEuros, minimumNextBidCents)
    switch (result.status) {
      case "empty":
      case "invalid":
        toast.error("Enter a valid max amount.")
        return
      case "below_minimum":
        toast.error(
          `Max bid must be at least ${formatEuro(result.minimumCents)}.`
        )
        return
      case "ok":
        setPendingMaxBidCents(result.cents)
    }
  }

  const submitMaxBid = async () => {
    if (pendingMaxBidCents === null) return
    setIsSubmittingMaxBid(true)
    try {
      await setMaxBid({
        sessionToken,
        auctionId,
        maxAmountCents: pendingMaxBidCents,
      })
      toast.success("Max bid updated.")
      setMaxAmountEurosSynced((pendingMaxBidCents / 100).toFixed(2))
      setPendingMaxBidCents(null)
    } catch (caught) {
      toast.error(toSponsorBidErrorMessage(caught))
    } finally {
      setIsSubmittingMaxBid(false)
    }
  }

  const auctionEnded = auction.state === "closed"
  const closingStatusText = auctionEnded
    ? `Closed ${formatDateTime(auction.endsAt)}`
    : auction.state === "scheduled"
      ? `Opens in ${formatAuctionCountdown(auction.startsAt, now)}`
      : `Closes in ${formatAuctionCountdown(auction.endsAt, now)}`
  const isSealedPriceHidden =
    isSealedAuctionFramework(auction.framework) && auction.state !== "closed"
  const isClosedSealedAuction =
    isSealedAuctionFramework(auction.framework) && auction.state === "closed"
  const currentPriceCentsForDisplay = displayAuctionPriceCents(auction)
  const bidActivityItems = data.events
    .slice()
    .reverse()
    .map((event) => ({
      id: event.id,
      sponsorLabel: event.sponsorLabel,
      amountLabel: formatEuro(event.amountCents),
      isOwnBid: event.isOwnBid,
      typeLabel: event.isOwnBid ? (event.isAuto ? "Auto" : "Manual") : "Bid",
      createdAtLabel: formatDateTime(event.createdAt),
    }))
  const isWinningProxyBidder =
    isProxyAuction && auction.sponsorBidStatus === "winning"
  const directBidCopy = proxyDirectBidCopy(auction.sponsorBidStatus)
  const maxBidCopy = proxyMaxBidCopy(data.myMaxBidCents)
  const proxyStatusNotice = isWinningProxyBidder
    ? "You are currently winning! The proxy system will automatically bid on your behalf up to your secret maximum."
    : auction.sponsorBidStatus === "not_winning"
      ? "You are not winning. Place a counter bid to regain the lead, or raise your secret max so proxy bidding can respond for you."
      : "You have not bid yet. Place a visible bid, set a secret max, or do both before the auction closes."
  const isClosingSoon =
    auction.state === "active" && auction.endsAt - now < 10 * 60 * 1000
  const canBid = data.canBid
  const myMaxBidSummaryText =
    data.myMaxBidCents !== undefined
      ? formatEuro(data.myMaxBidCents)
      : "No max bid set"

  return (
    <PortalPageShell maxWidthClassName="max-w-5xl">
      <SponsorPageHeader
        title={auction.competitionName}
        subtitle={auctionFrameworkLabel(auction.framework)}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsBiddingHelpOpen(true)
              }}
            >
              <Info className="size-4" />
              {SPONSORSHIP_BIDDING_HELP_TITLE}
            </Button>
            <Button asChild variant="outline">
              <AppLink href="/auctions">
                <ArrowLeft className="size-4" />
                Back to auctions
              </AppLink>
            </Button>
          </>
        }
      />

      {isProxyAuction ? (
        <AuctionProxyHeroStatusCard
          currentPriceLabel={
            auction.state === "closed" ? "Final price" : "Current price"
          }
          currentPriceText={formatEuro(currentPriceCentsForDisplay)}
          closesAtText={closingStatusText}
          isClosingSoon={isClosingSoon}
          sponsorBidStatus={auction.sponsorBidStatus}
          myMaxBidText={myMaxBidSummaryText}
        />
      ) : (
        <AuctionBiddingSummaryCard
          stateLabel={sponsorshipStateLabel(auction.state)}
          stateVariant={sponsorshipStateBadgeVariant(auction.state)}
          helpTitle={SPONSORSHIP_BIDDING_HELP_TITLE}
          closesAtText={closingStatusText}
          priceLabel={
            isSealedPriceHidden
              ? "Current price hidden"
              : isClosedSealedAuction
                ? "Winning bid"
                : "Current price"
          }
          priceValue={
            isSealedPriceHidden
              ? "Sealed until close"
              : formatEuro(currentPriceCentsForDisplay)
          }
          sponsorBidStatus={auction.sponsorBidStatus}
          personalMetricLabel="Your latest bid"
          personalMetricText={
            data.myLastBidCents !== undefined
              ? formatEuro(data.myLastBidCents)
              : "No bid yet"
          }
        />
      )}

      <AuctionBiddingHelpDialog
        framework={auction.framework}
        open={isBiddingHelpOpen}
        onOpenChange={setIsBiddingHelpOpen}
      />

      {auction.state === "active" && canBid ? (
        isProxyAuction ? (
          <AuctionProxyBiddingPanels
            currency={auction.currency}
            minimumNextBidText={formatEuro(minimumNextBidCents)}
            amountEuros={amountEuros}
            maxAmountEuros={maxAmountEuros}
            minimumNextBidEuros={minimumNextBidEuros}
            directBidTitle={directBidCopy.title}
            directBidDescription={directBidCopy.description}
            directBidSubmitLabel={directBidCopy.submitLabel}
            maxBidTitle={maxBidCopy.title}
            maxBidDescription={maxBidCopy.description}
            maxBidSubmitLabel={maxBidCopy.submitLabel}
            statusNotice={proxyStatusNotice}
            sponsorBidStatus={auction.sponsorBidStatus}
            isSubmittingNormalBid={isSubmittingBid}
            isSubmittingMaxBid={isSubmittingMaxBid}
            normalBidConfirmation={
              pendingBidCents !== null
                ? {
                    open: true,
                    title: directBidCopy.confirmationTitle,
                    description: directBidCopy.confirmationDescription,
                    amountLabel: "Visible bid",
                    amountValue: formatEuro(pendingBidCents),
                    detailLabel: "Current effect",
                    detailValue: isWinningProxyBidder
                      ? "Raises visible price"
                      : "May trigger proxy response",
                    confirmLabel: directBidCopy.submitLabel,
                    isSubmitting: isSubmittingBid,
                    icon: <ArrowUpRight className="size-5" aria-hidden />,
                    onOpenChange: (open) => {
                      if (!open) setPendingBidCents(null)
                    },
                    onConfirm: () => {
                      void submitBid()
                    },
                  }
                : undefined
            }
            maxBidConfirmation={
              pendingMaxBidCents !== null
                ? {
                    open: true,
                    title: maxBidCopy.confirmationTitle,
                    description: maxBidCopy.confirmationDescription,
                    amountLabel: "Secret max",
                    amountValue: formatEuro(pendingMaxBidCents),
                    detailLabel: "Current effect",
                    detailValue: "Stays hidden",
                    confirmLabel: maxBidCopy.submitLabel,
                    isSubmitting: isSubmittingMaxBid,
                    icon: <ShieldCheck className="size-5" aria-hidden />,
                    onOpenChange: (open) => {
                      if (!open) setPendingMaxBidCents(null)
                    },
                    onConfirm: () => {
                      void submitMaxBid()
                    },
                  }
                : undefined
            }
            onAmountChange={setAmountEuros}
            onMaxAmountChange={setMaxAmountEurosSynced}
            onSubmitNormalBid={(event: SubmitEvent) => {
              requestSubmitBid(event)
            }}
            onSubmitMaxBid={(event: SubmitEvent) => {
              requestSubmitMaxBid(event)
            }}
          />
        ) : (
          <AuctionBiddingActionCard
            bidForm={{
              title: "Submit sealed bid",
              description:
                "Enter the amount you are willing to pay. You can update it before the auction closes.",
              minimumLabel: "Minimum sealed bid",
              minimumValue: formatEuro(minimumBidCents),
              minimumHint: "Only your latest submitted sealed bid counts.",
              inputId: "amount",
              inputLabel: "Bid amount (EUR)",
              inputValue: amountEuros,
              inputMin: minimumBidEuros,
              inputPlaceholder: minimumBidEuros,
              onInputChange: setAmountEuros,
              onSubmit: (event: SubmitEvent) => {
                requestSubmitBid(event)
              },
              submitLabel: "Submit sealed bid",
              isSubmitting: isSubmittingBid,
            }}
            sealedNotice={
              data.myLastBidCents !== undefined
                ? `Your submitted bid is ${formatEuro(data.myLastBidCents)}. Submitting again replaces it.`
                : "You have not submitted a sealed bid yet."
            }
            confirmation={
              pendingBidCents !== null
                ? {
                    open: true,
                    title: "Submit this sealed bid?",
                    description:
                      "Only your latest sealed bid counts. The amount stays hidden until the auction closes.",
                    amountLabel: "Sealed bid",
                    amountValue: formatEuro(pendingBidCents),
                    detailLabel: "Visibility",
                    detailValue: "Hidden until close",
                    confirmLabel: "Submit sealed bid",
                    isSubmitting: isSubmittingBid,
                    icon: <ShieldCheck className="size-5" aria-hidden />,
                    onOpenChange: (open) => {
                      if (!open) setPendingBidCents(null)
                    },
                    onConfirm: () => {
                      void submitBid()
                    },
                  }
                : undefined
            }
          />
        )
      ) : auction.state === "active" ? (
        <Alert>
          <AlertTitle>View-only access</AlertTitle>
          <AlertDescription>
            You can review this auction, but your contact does not have
            permission to place bids. Ask your sponsor administrator to enable
            bidding for your account.
          </AlertDescription>
        </Alert>
      ) : (
        <AuctionUnavailableCard
          message={
            auction.state === "scheduled"
              ? `Bidding is not open yet. ${closingStatusText}.`
              : "Bidding is closed for this auction."
          }
        />
      )}

      <AuctionCompetitionSummaryPanel
        summary={auction.competitionSummary}
        source={auction.competitionSummarySource}
      />

      <AuctionBidActivityCard
        isProxyAuction={isProxyAuction}
        description={
          isProxyAuction
            ? "Your bids are marked as You. Other sponsors are anonymized."
            : "Sealed bid activity is hidden until auction close."
        }
        bidHistoryVisible={data.bidHistoryVisible}
        items={bidActivityItems}
        sealedMessage={
          data.myLastBidCents !== undefined
            ? `Your current sealed bid is ${formatEuro(data.myLastBidCents)}.`
            : "No sealed bid has been submitted yet."
        }
        unavailableMessage="Bid history is unavailable until bidding opens."
        emptyMessage="No bids yet."
      />
    </PortalPageShell>
  )
}
