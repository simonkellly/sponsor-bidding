import type { ComponentProps, ReactNode } from "react"
import {
  AuctionBidConfirmationDialog,
  type AuctionBidConfirmation,
} from "./auction-bid-controls"
export { AuctionProxyBiddingPanels } from "./auction-bid-controls"
import { Clock3, Gavel, Info, ShieldCheck, Timer } from "lucide-react"
import type { SponsorBidStatus } from "../domain/sponsor-bid-status"
import { SponsorBidStatusBadge } from "./sponsor-bid-status-badge"
import { SponsorMetricTile, SponsorMutedPanel } from "./sponsor-metric-tile"
import { STAT_CARD_EMPHASIS_CLASS } from "@si/ui/theme-constants"
import { SponsorButtonSpinner, SponsorFeatureIcon } from "./sponsor-ui"
import { Alert, AlertDescription, AlertTitle } from "@si/ui/alert"
import { Badge, type badgeVariants } from "@si/ui/badge"
import type { VariantProps } from "class-variance-authority"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import { Field, FieldLabel } from "@si/ui/field"
import { Input } from "@si/ui/input"

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>

export interface AuctionSummaryMetric {
  label: string
  value: string
}

export interface AuctionBidActivityItem {
  id: string
  sponsorLabel: string
  amountLabel: string
  isOwnBid: boolean
  typeLabel: string
  createdAtLabel: string
}

interface AuctionBiddingSummaryCardProps {
  stateLabel: string
  stateVariant: BadgeVariant
  helpTitle: string
  onHelpClick?: () => void
  closesAtText: string
  priceLabel: string
  priceValue: string
  sponsorBidStatus?: SponsorBidStatus
  personalMetricLabel?: string
  personalMetricText?: string
  metrics?: AuctionSummaryMetric[]
}

export function AuctionProxyHeroStatusCard({
  currentPriceLabel,
  currentPriceText,
  closesAtText,
  isClosingSoon = false,
  sponsorBidStatus,
  myMaxBidText,
}: {
  currentPriceLabel: string
  currentPriceText: string
  closesAtText: string
  isClosingSoon?: boolean
  sponsorBidStatus?: SponsorBidStatus
  myMaxBidText: string
}) {
  return (
    <Card>
      <CardContent className="grid gap-6 py-6 sm:grid-cols-2 sm:items-start">
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{currentPriceLabel}</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">
            {currentPriceText}
          </p>
          <Badge variant={isClosingSoon ? "destructive" : "secondary"}>
            <Timer className="size-3.5" aria-hidden />
            {closesAtText}
          </Badge>
        </div>
        <div className="space-y-3 sm:text-right">
          <p className="text-sm text-muted-foreground sm:sr-only">
            Your status
          </p>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <SponsorBidStatusBadge status={sponsorBidStatus} showDot />
          </div>
          <div className="space-y-1 sm:ml-auto sm:max-w-xs">
            <p className="text-sm text-muted-foreground">Your secret max bid</p>
            <p className="text-xl font-semibold tabular-nums">{myMaxBidText}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function AuctionBiddingSummaryCard({
  stateLabel,
  stateVariant,
  helpTitle,
  onHelpClick,
  closesAtText,
  priceLabel,
  priceValue,
  sponsorBidStatus,
  personalMetricLabel,
  personalMetricText,
  metrics,
}: AuctionBiddingSummaryCardProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={stateVariant}>{stateLabel}</Badge>
              <SponsorBidStatusBadge status={sponsorBidStatus} showDot />
            </div>
            <div>
              <CardDescription>Auction status</CardDescription>
              <CardTitle className="text-2xl tabular-nums sm:text-3xl">
                {priceValue}
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">{priceLabel}</p>
            </div>
          </div>
          {onHelpClick ? (
            <Button type="button" variant="outline" onClick={onHelpClick}>
              <Info className="size-4" />
              {helpTitle}
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {metrics !== undefined && metrics.length > 0 ? (
          <div className="space-y-3">
            <SponsorMetricTile label="Deadline">
              {closesAtText}
            </SponsorMetricTile>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {metrics.map((metric) => (
                <SponsorMetricTile
                  key={metric.label}
                  label={metric.label}
                  valueClassName="tabular-nums"
                >
                  {metric.value}
                </SponsorMetricTile>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <SponsorMetricTile label="Deadline">
              {closesAtText}
            </SponsorMetricTile>
            <SponsorMetricTile label={priceLabel} valueClassName="tabular-nums">
              {priceValue}
            </SponsorMetricTile>
            {personalMetricLabel !== undefined &&
            personalMetricText !== undefined ? (
              <SponsorMetricTile
                label={personalMetricLabel}
                valueClassName="tabular-nums"
              >
                {personalMetricText}
              </SponsorMetricTile>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

interface AuctionAmountFormConfig {
  title: string
  description: string
  minimumLabel: string
  minimumValue: string
  minimumHint?: string
  inputId: string
  inputLabel: string
  inputValue: string
  inputMin: string
  inputStep?: string
  inputPlaceholder?: string
  helperText?: ReactNode
  onInputChange: (value: string) => void
  onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]>
  submitLabel: string
  isSubmitting?: boolean
  submitIcon?: ReactNode
}

function AuctionAmountForm({
  title,
  description,
  minimumLabel,
  minimumValue,
  minimumHint,
  inputId,
  inputLabel,
  inputValue,
  inputMin,
  inputStep = "0.01",
  inputPlaceholder,
  helperText,
  onInputChange,
  onSubmit,
  submitLabel,
  isSubmitting = false,
  submitIcon,
}: AuctionAmountFormConfig) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,auto)]">
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <SponsorMetricTile
          label={minimumLabel}
          align="right"
          valueClassName="text-lg font-semibold tabular-nums"
        >
          {minimumValue}
          {minimumHint !== undefined && minimumHint.length > 0 ? (
            <p className="mt-1 text-xs font-normal text-muted-foreground">
              {minimumHint}
            </p>
          ) : null}
        </SponsorMetricTile>
      </div>
      <form className="grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={onSubmit}>
        <Field>
          <FieldLabel htmlFor={inputId}>{inputLabel}</FieldLabel>
          <Input
            id={inputId}
            type="number"
            min={inputMin}
            step={inputStep}
            value={inputValue}
            onChange={(event) => {
              onInputChange(event.target.value)
            }}
            placeholder={inputPlaceholder}
            disabled={isSubmitting}
            className="h-11 text-base tabular-nums"
          />
          {helperText !== undefined ? (
            <p className="text-sm text-muted-foreground">{helperText}</p>
          ) : null}
        </Field>
        <div className="flex items-end">
          <Button
            type="submit"
            className="h-11 w-full sm:min-w-36"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <SponsorButtonSpinner />
            ) : (
              <>
                {submitIcon}
                {submitLabel}
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}

export function AuctionBiddingActionCard({
  bidForm,
  sealedNotice,
  confirmation,
}: {
  bidForm: AuctionAmountFormConfig
  sealedNotice?: ReactNode
  confirmation?: AuctionBidConfirmation
}) {
  return (
    <>
      <Card className={STAT_CARD_EMPHASIS_CLASS}>
        <CardHeader>
          <div className="flex items-start gap-3">
            <SponsorFeatureIcon icon={Gavel} />
            <div className="min-w-0">
              <CardTitle>Bid on this sponsorship</CardTitle>
              <CardDescription>
                Your bid is hidden during the auction and can be updated before
                close.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {sealedNotice !== undefined ? (
            <Alert>
              <ShieldCheck className="size-4" />
              <AlertTitle>Sealed bid</AlertTitle>
              <AlertDescription>{sealedNotice}</AlertDescription>
            </Alert>
          ) : null}
          <AuctionAmountForm {...bidForm} />
        </CardContent>
      </Card>
      {confirmation !== undefined ? (
        <AuctionBidConfirmationDialog {...confirmation} />
      ) : null}
    </>
  )
}

export function AuctionUnavailableCard({ message }: { message: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 py-4 text-sm text-muted-foreground">
        <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div>{message}</div>
      </CardContent>
    </Card>
  )
}

interface AuctionBidActivityCardProps {
  description: ReactNode
  isProxyAuction: boolean
  bidHistoryVisible: boolean
  items: AuctionBidActivityItem[]
  sealedMessage: string
  unavailableMessage: string
  emptyMessage: string
}

export function AuctionBidActivityCard({
  description,
  isProxyAuction,
  bidHistoryVisible,
  items,
  sealedMessage,
  unavailableMessage,
  emptyMessage,
}: AuctionBidActivityCardProps) {
  const announcement = !isProxyAuction
    ? sealedMessage
    : !bidHistoryVisible
      ? unavailableMessage
      : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4" />
          Bid Activity
        </CardTitle>
        <CardDescription>
          {isProxyAuction ? (
            <>
              <Clock3 className="mr-1 inline size-3.5" />
              {description}
            </>
          ) : (
            description
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {announcement !== null ? (
          <SponsorMutedPanel>{announcement}</SponsorMutedPanel>
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground">{emptyMessage}</div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-2">
                <Badge variant={item.isOwnBid ? "default" : "secondary"}>
                  {item.sponsorLabel}
                </Badge>
                <span className="font-medium tabular-nums">
                  {item.amountLabel}
                </span>
                <Badge variant="outline">{item.typeLabel}</Badge>
              </div>
              <span className="text-xs text-muted-foreground">
                {item.createdAtLabel}
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
