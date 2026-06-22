export type SponsorshipLifecycle = "upcoming" | "ongoing" | "completed"

function parseLocalDate(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

export function resolveSponsorshipLifecycle(input: {
  startDate: string
  endDate: string
  now?: number
}): SponsorshipLifecycle {
  const now = input.now ?? Date.now()
  const start = parseLocalDate(input.startDate)
  const end = parseLocalDate(input.endDate)

  if (start === null || end === null) {
    return "upcoming"
  }

  const endOfDay = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate(),
    23,
    59,
    59,
    999
  )

  if (now < start.getTime()) {
    return "upcoming"
  }
  if (now > endOfDay.getTime()) {
    return "completed"
  }
  return "ongoing"
}

const lifecycleSortRank: Record<SponsorshipLifecycle, number> = {
  ongoing: 0,
  upcoming: 1,
  completed: 2,
}

export function compareSponsorshipLifecycle(
  left: SponsorshipLifecycle,
  right: SponsorshipLifecycle
): number {
  return lifecycleSortRank[left] - lifecycleSortRank[right]
}

export function compareSponsorshipCompetitionDates(
  left: { lifecycle: SponsorshipLifecycle; startDate: string; endDate: string },
  right: { lifecycle: SponsorshipLifecycle; startDate: string; endDate: string }
): number {
  const lifecycleOrder = compareSponsorshipLifecycle(
    left.lifecycle,
    right.lifecycle
  )
  if (lifecycleOrder !== 0) return lifecycleOrder
  return left.lifecycle === "completed"
    ? right.endDate.localeCompare(left.endDate)
    : left.startDate.localeCompare(right.startDate)
}
