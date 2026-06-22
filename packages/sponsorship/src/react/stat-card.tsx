import type { ReactNode } from "react"
import { Card, CardDescription, CardHeader, CardTitle } from "@si/ui/card"
import { STAT_CARD_EMPHASIS_CLASS } from "@si/ui/theme-constants"
import { cn } from "@si/ui/utils"

export function StatCard({
  label,
  value,
  description,
  emphasis,
  valueClassName,
}: {
  label: string
  value: ReactNode
  description: string
  emphasis?: boolean
  valueClassName?: string
}) {
  return (
    <Card className={emphasis === true ? STAT_CARD_EMPHASIS_CLASS : undefined}>
      <CardHeader className="gap-1 pb-3">
        <CardDescription className="text-xs font-medium tracking-wide uppercase">
          {label}
        </CardDescription>
        <CardTitle className={cn("text-3xl tabular-nums", valueClassName)}>
          {value}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardHeader>
    </Card>
  )
}
