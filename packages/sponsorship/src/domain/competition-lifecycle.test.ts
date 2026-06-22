import { describe, expect, test } from "vitest"
import {
  compareSponsorshipCompetitionDates,
  resolveSponsorshipLifecycle,
} from "./competition-lifecycle"

describe("resolveSponsorshipLifecycle", () => {
  test("returns upcoming before the event starts", () => {
    expect(
      resolveSponsorshipLifecycle({
        startDate: "2026-09-05",
        endDate: "2026-09-06",
        now: new Date(2026, 8, 1).getTime(),
      })
    ).toBe("upcoming")
  })

  test("returns ongoing during the event window", () => {
    expect(
      resolveSponsorshipLifecycle({
        startDate: "2026-09-05",
        endDate: "2026-09-06",
        now: new Date(2026, 8, 5, 12).getTime(),
      })
    ).toBe("ongoing")
  })

  test("returns completed after the event ends", () => {
    expect(
      resolveSponsorshipLifecycle({
        startDate: "2026-09-05",
        endDate: "2026-09-06",
        now: new Date(2026, 8, 7).getTime(),
      })
    ).toBe("completed")
  })

  test("sorts ongoing first, upcoming soonest, and completed most recent", () => {
    const items = [
      {
        lifecycle: "completed" as const,
        startDate: "2025-01-01",
        endDate: "2025-01-02",
      },
      {
        lifecycle: "upcoming" as const,
        startDate: "2027-06-01",
        endDate: "2027-06-02",
      },
      {
        lifecycle: "ongoing" as const,
        startDate: "2026-06-01",
        endDate: "2026-06-02",
      },
      {
        lifecycle: "upcoming" as const,
        startDate: "2027-01-01",
        endDate: "2027-01-02",
      },
      {
        lifecycle: "completed" as const,
        startDate: "2025-06-01",
        endDate: "2025-06-02",
      },
    ]
    expect(
      items
        .sort(compareSponsorshipCompetitionDates)
        .map((item) => item.startDate)
    ).toEqual([
      "2026-06-01",
      "2027-01-01",
      "2027-06-01",
      "2025-06-01",
      "2025-01-01",
    ])
  })
})
