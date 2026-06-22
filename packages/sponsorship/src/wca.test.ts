import { afterEach, describe, expect, test, vi } from "vitest"
import { fetchWcaCompetitionSummary, listMyWcaCompetitions } from "./wca"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("shared WCA competition client", () => {
  test("maps a public competition into the sponsorship summary contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          name: "Example Open 2027",
          start_date: "2027-04-01",
          end_date: "2027-04-02",
          venue_address: "Example Venue",
          competitor_limit: 100,
          event_ids: ["333", "222"],
        })
      )
    )

    await expect(
      fetchWcaCompetitionSummary({
        baseUrl: "https://www.worldcubeassociation.org/",
        competitionId: "ExampleOpen2027",
      })
    ).resolves.toMatchObject({
      name: "Example Open 2027",
      address: "Example Venue",
      competitorLimit: 100,
      eventIds: ["333", "222"],
    })
  })

  test("deduplicates service-account competition groups", async () => {
    const competition = {
      id: "ExampleOpen2027",
      name: "Example Open 2027",
      city: "Dublin",
      country_iso2: "IE",
      start_date: "2027-04-01",
      end_date: "2027-04-02",
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          future_competitions: [competition],
          past_competitions: [],
          bookmarked_competitions: [competition],
        })
      )
    )

    await expect(
      listMyWcaCompetitions({
        baseUrl: "https://www.worldcubeassociation.org",
        accessToken: "test-token",
      })
    ).resolves.toEqual([
      {
        id: "ExampleOpen2027",
        name: "Example Open 2027",
        city: "Dublin",
        countryIso2: "IE",
        startDate: "2027-04-01",
        endDate: "2027-04-02",
      },
    ])
  })
})
