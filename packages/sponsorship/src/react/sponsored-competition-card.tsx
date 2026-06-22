import { ArrowRight, Calendar } from "lucide-react"
import type { ReactNode } from "react"
import { Avatar, AvatarFallback } from "@si/ui/avatar"
import { Badge } from "@si/ui/badge"
import { Card, CardContent } from "@si/ui/card"
import { formatDateRange } from "@si/ui/date-format"
import { cn } from "@si/ui/utils"
import type { SponsorshipCompetitionSummary } from "../api/portal"
import type { SponsorshipLifecycle } from "../domain/competition-lifecycle"
import {
  sponsorshipLifecycleBadgeVariant,
  sponsorshipLifecycleStatusText,
} from "./sponsorship-ui"

export interface SponsoredCompetitionCardProps {
  competitionName: string
  competitionSummary: Pick<
    SponsorshipCompetitionSummary,
    "startDate" | "endDate"
  >
  lifecycle: SponsorshipLifecycle
  managementAuctionId?: string
  renderAuctionLink?: (props: {
    href: string
    className?: string
    children: ReactNode
  }) => ReactNode
}

function competitionInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase()
}

function lifecycleBadgeClassName(lifecycle: SponsorshipLifecycle): string {
  switch (lifecycle) {
    case "upcoming":
      return "bg-green-500/10 text-green-600 border-green-500/20 dark:text-green-500"
    case "ongoing":
      return "bg-primary/10 text-primary border-primary/20"
    case "completed":
      return "bg-muted/80 text-muted-foreground border-border"
  }
}

export function SponsoredCompetitionCard({
  competitionName,
  competitionSummary,
  lifecycle,
  managementAuctionId,
  renderAuctionLink,
}: SponsoredCompetitionCardProps) {
  const eventDates = formatDateRange(
    competitionSummary.startDate,
    competitionSummary.endDate
  )
  const statusText = sponsorshipLifecycleStatusText(
    lifecycle,
    competitionSummary.startDate
  )
  const hasAuction = managementAuctionId !== undefined
  const card = (
    <Card
      className={cn(
        "group relative overflow-hidden py-0 transition-all duration-300",
        hasAuction
          ? "cursor-pointer hover:border-green-500/50 hover:bg-muted/50"
          : "border-dashed bg-muted/20"
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-10 shrink-0 border-2 border-background shadow-sm">
            <AvatarFallback className="bg-linear-to-br from-green-400 to-emerald-700 text-sm font-bold text-white">
              {competitionInitials(competitionName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 text-base leading-snug font-semibold">
                {competitionName}
              </p>
              <Badge
                variant={sponsorshipLifecycleBadgeVariant(lifecycle)}
                className={cn("shrink-0", lifecycleBadgeClassName(lifecycle))}
              >
                {statusText}
              </Badge>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Calendar className="size-4 shrink-0" aria-hidden />
          <span>{eventDates}</span>
        </div>

        <div className="mt-4 flex justify-end">
          <span className="flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors group-hover:text-green-600 dark:group-hover:text-green-500">
            {hasAuction ? "View auction" : "Manual sponsorship"}
            {hasAuction ? (
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            ) : null}
          </span>
        </div>
      </CardContent>
    </Card>
  )

  if (!hasAuction) {
    return card
  }

  const linkClassName =
    "block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
  const href = `/auctions/${managementAuctionId}`

  if (renderAuctionLink !== undefined) {
    return renderAuctionLink({ href, className: linkClassName, children: card })
  }

  return (
    <a href={href} className={linkClassName}>
      {card}
    </a>
  )
}
