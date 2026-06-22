import type { ReactNode } from "react"
import { cn } from "@si/ui/utils"

export function SponsorPageShell({
  children,
  maxWidthClassName = "max-w-6xl",
  banner,
}: {
  children: ReactNode
  maxWidthClassName?: string
  banner?: ReactNode
}) {
  return (
    <div className="min-h-svh bg-background px-4 py-4 sm:px-6">
      <div className={cn("mx-auto w-full space-y-4", maxWidthClassName)}>
        {banner}
        {children}
      </div>
    </div>
  )
}

export function SponsorPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold">{title}</h1>
        {subtitle !== undefined && subtitle.length > 0 ? (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {actions != null ? (
        <div className="flex items-center gap-2">{actions}</div>
      ) : null}
    </header>
  )
}
