import type { ComponentProps, ReactNode } from "react"
import { useState } from "react"
import {
  AlertTriangle,
  ArrowUpRight,
  Gavel,
  Info,
  ShieldCheck,
} from "lucide-react"
import type { SponsorBidStatus } from "../domain/sponsor-bid-status"
import { SponsorBidStatusBadge } from "./sponsor-bid-status-badge"
import { SponsorButtonSpinner, SponsorFeatureIcon } from "./sponsor-ui"
import { STAT_CARD_EMPHASIS_CLASS } from "@si/ui/theme-constants"
import { Alert, AlertDescription, AlertTitle } from "@si/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@si/ui/alert-dialog"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@si/ui/dialog"
import { Field, FieldLabel } from "@si/ui/field"
import { Input } from "@si/ui/input"
import { Separator } from "@si/ui/separator"

export interface AuctionBidConfirmation {
  open: boolean
  title: string
  description: string
  amountLabel: string
  amountValue: string
  detailLabel: string
  detailValue: string
  confirmLabel: string
  isSubmitting: boolean
  icon: ReactNode
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function AuctionBidConfirmationDialog({
  open,
  title,
  description,
  amountLabel,
  amountValue,
  detailLabel,
  detailValue,
  confirmLabel,
  isSubmitting,
  icon,
  onOpenChange,
  onConfirm,
}: AuctionBidConfirmation) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>{icon}</AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-2 rounded-md border bg-muted/20 p-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{amountLabel}</span>
            <span className="font-semibold tabular-nums">{amountValue}</span>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{detailLabel}</span>
            <span className="text-right font-medium">{detailValue}</span>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={isSubmitting} onClick={onConfirm}>
            {isSubmitting ? <SponsorButtonSpinner /> : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface ProxyCompactBidFormProps {
  inputId: string
  inputLabel: string
  inputValue: string
  inputMin: string
  inputPlaceholder?: string
  minimumHint: string
  submitLabel: string
  submitIcon?: ReactNode
  isSubmitting?: boolean
  onInputChange: (value: string) => void
  onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]>
}

function ProxyCompactBidForm({
  inputId,
  inputLabel,
  inputValue,
  inputMin,
  inputPlaceholder,
  minimumHint,
  submitLabel,
  submitIcon,
  isSubmitting = false,
  onInputChange,
  onSubmit,
}: ProxyCompactBidFormProps) {
  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <Field>
        <FieldLabel htmlFor={inputId}>{inputLabel}</FieldLabel>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <Input
            id={inputId}
            type="number"
            min={inputMin}
            step="0.01"
            value={inputValue}
            onChange={(event) => {
              onInputChange(event.target.value)
            }}
            placeholder={inputPlaceholder}
            disabled={isSubmitting}
            className="h-11 text-base tabular-nums"
          />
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
        <p className="text-sm text-muted-foreground">{minimumHint}</p>
      </Field>
    </form>
  )
}

function AuctionRaiseVisiblePriceDialog({
  open,
  onOpenChange,
  amountEuros,
  minimumNextBidText,
  minimumNextBidEuros,
  directBidSubmitLabel,
  isSubmitting,
  isConfirmationOpen,
  onAmountChange,
  onSubmit,
  currency,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  amountEuros: string
  minimumNextBidText: string
  minimumNextBidEuros: string
  directBidSubmitLabel: string
  isSubmitting: boolean
  isConfirmationOpen: boolean
  onAmountChange: (value: string) => void
  onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]>
  currency: string
}) {
  return (
    <Dialog open={open && !isConfirmationOpen} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          Bid again while winning
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Raise visible price</DialogTitle>
          <DialogDescription>
            Increase the current auction price that everyone sees.
          </DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>You are already winning</AlertTitle>
          <AlertDescription>
            Raising the visible price increases the current auction price for
            everyone, effectively bidding against your own proxy.
          </AlertDescription>
        </Alert>
        <ProxyCompactBidForm
          inputId="raise-visible-bid"
          inputLabel={`Bid amount (${currency})`}
          inputValue={amountEuros}
          inputMin={minimumNextBidEuros}
          inputPlaceholder={minimumNextBidEuros}
          minimumHint={`Minimum next bid: ${minimumNextBidText}`}
          submitLabel={directBidSubmitLabel}
          submitIcon={<ArrowUpRight className="size-4" />}
          isSubmitting={isSubmitting}
          onInputChange={onAmountChange}
          onSubmit={onSubmit}
        />
        <DialogFooter className="sm:justify-end">
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={isSubmitting}>
              Cancel
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export interface AuctionProxyBiddingPanelsProps {
  minimumNextBidText: string
  amountEuros: string
  maxAmountEuros: string
  minimumNextBidEuros: string
  directBidTitle: string
  directBidDescription: string
  directBidSubmitLabel: string
  maxBidTitle: string
  maxBidDescription: string
  maxBidSubmitLabel: string
  statusNotice: ReactNode
  sponsorBidStatus?: SponsorBidStatus
  isSubmittingNormalBid: boolean
  isSubmittingMaxBid: boolean
  normalBidConfirmation?: AuctionBidConfirmation
  maxBidConfirmation?: AuctionBidConfirmation
  onAmountChange: (value: string) => void
  onMaxAmountChange: (value: string) => void
  onSubmitNormalBid: NonNullable<ComponentProps<"form">["onSubmit"]>
  onSubmitMaxBid: NonNullable<ComponentProps<"form">["onSubmit"]>
  currency: string
}

export function AuctionProxyBiddingPanels({
  minimumNextBidText,
  amountEuros,
  maxAmountEuros,
  minimumNextBidEuros,
  directBidTitle,
  directBidDescription,
  directBidSubmitLabel,
  maxBidTitle,
  maxBidDescription,
  maxBidSubmitLabel,
  statusNotice,
  sponsorBidStatus,
  isSubmittingNormalBid,
  isSubmittingMaxBid,
  normalBidConfirmation,
  maxBidConfirmation,
  onAmountChange,
  onMaxAmountChange,
  onSubmitNormalBid,
  onSubmitMaxBid,
  currency,
}: AuctionProxyBiddingPanelsProps) {
  const isWinning = sponsorBidStatus === "winning"
  const maxBidMinimumHint = `Minimum allowed max bid is ${minimumNextBidText}`
  const [raiseVisibleOpen, setRaiseVisibleOpen] = useState(false)

  if (isWinning) {
    return (
      <>
        <Card className={STAT_CARD_EMPHASIS_CLASS}>
          <CardHeader>
            <div className="flex items-start gap-3">
              <SponsorFeatureIcon icon={ShieldCheck} />
              <div className="min-w-0">
                <CardTitle>Manage proxy bid</CardTitle>
                <CardDescription>{statusNotice}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ProxyCompactBidForm
              inputId="max-bid"
              inputLabel={`Update secret max bid (${currency})`}
              inputValue={maxAmountEuros}
              inputMin={minimumNextBidEuros}
              inputPlaceholder={minimumNextBidEuros}
              minimumHint={maxBidMinimumHint}
              submitLabel={maxBidSubmitLabel}
              submitIcon={<ShieldCheck className="size-4" />}
              isSubmitting={isSubmittingMaxBid}
              onInputChange={onMaxAmountChange}
              onSubmit={onSubmitMaxBid}
            />
            <AuctionRaiseVisiblePriceDialog
              open={raiseVisibleOpen}
              onOpenChange={setRaiseVisibleOpen}
              amountEuros={amountEuros}
              minimumNextBidText={minimumNextBidText}
              minimumNextBidEuros={minimumNextBidEuros}
              directBidSubmitLabel={directBidSubmitLabel}
              isSubmitting={isSubmittingNormalBid}
              isConfirmationOpen={normalBidConfirmation?.open ?? false}
              onAmountChange={onAmountChange}
              onSubmit={(event) => {
                onSubmitNormalBid(event)
                setRaiseVisibleOpen(false)
              }}
              currency={currency}
            />
          </CardContent>
        </Card>
        {normalBidConfirmation !== undefined ? (
          <AuctionBidConfirmationDialog {...normalBidConfirmation} />
        ) : null}
        {maxBidConfirmation !== undefined ? (
          <AuctionBidConfirmationDialog {...maxBidConfirmation} />
        ) : null}
      </>
    )
  }

  return (
    <>
      <Card className={STAT_CARD_EMPHASIS_CLASS}>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <SponsorFeatureIcon icon={Gavel} />
              <div className="min-w-0">
                <CardTitle>{directBidTitle}</CardTitle>
                <CardDescription>{directBidDescription}</CardDescription>
              </div>
            </div>
            <SponsorBidStatusBadge status={sponsorBidStatus} showDot />
          </div>
        </CardHeader>
        <CardContent>
          <ProxyCompactBidForm
            inputId="normal-bid"
            inputLabel={`Bid amount (${currency})`}
            inputValue={amountEuros}
            inputMin={minimumNextBidEuros}
            inputPlaceholder={minimumNextBidEuros}
            minimumHint={`Minimum next bid: ${minimumNextBidText}`}
            submitLabel={directBidSubmitLabel}
            submitIcon={<ArrowUpRight className="size-4" />}
            isSubmitting={isSubmittingNormalBid}
            onInputChange={onAmountChange}
            onSubmit={onSubmitNormalBid}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <SponsorFeatureIcon icon={ShieldCheck} />
            <div className="min-w-0">
              <CardTitle>{maxBidTitle}</CardTitle>
              <CardDescription>{maxBidDescription}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <Info className="size-4" />
            <AlertDescription>{statusNotice}</AlertDescription>
          </Alert>
          <ProxyCompactBidForm
            inputId="max-bid"
            inputLabel={`Secret max bid (${currency})`}
            inputValue={maxAmountEuros}
            inputMin={minimumNextBidEuros}
            inputPlaceholder={minimumNextBidEuros}
            minimumHint={maxBidMinimumHint}
            submitLabel={maxBidSubmitLabel}
            submitIcon={<ShieldCheck className="size-4" />}
            isSubmitting={isSubmittingMaxBid}
            onInputChange={onMaxAmountChange}
            onSubmit={onSubmitMaxBid}
          />
        </CardContent>
      </Card>

      {normalBidConfirmation !== undefined ? (
        <AuctionBidConfirmationDialog {...normalBidConfirmation} />
      ) : null}
      {maxBidConfirmation !== undefined ? (
        <AuctionBidConfirmationDialog {...maxBidConfirmation} />
      ) : null}
    </>
  )
}
