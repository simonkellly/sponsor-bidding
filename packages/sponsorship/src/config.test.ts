import { describe, expect, test } from "vitest"
import { EBAY_DE_EUR_INCREMENT_BRACKETS } from "./domain/bidding"
import { defineSponsorshipConfig } from "./config"

const validConfig = {
  brand: {
    organisationName: "Example Organisation",
    portalName: "Sponsor Portal",
    supportEmail: "sponsors@example.com",
  },
  money: {
    currency: "EUR",
    minimumBidCents: 100,
    proxyIncrementBrackets: EBAY_DE_EUR_INCREMENT_BRACKETS,
  },
  locale: { locale: "en-IE", timeZone: "Europe/Dublin" },
  urls: {
    portal: "https://sponsors.example.com",
    admin: "https://admin.example.com",
  },
}

describe("defineSponsorshipConfig", () => {
  test("accepts a complete deployment configuration", () => {
    expect(defineSponsorshipConfig(validConfig)).toBe(validConfig)
  })

  test("rejects proxy increment gaps", () => {
    expect(() =>
      defineSponsorshipConfig({
        ...validConfig,
        money: {
          ...validConfig.money,
          proxyIncrementBrackets: [
            { minCents: 100, maxCents: 499, incrementCents: 20 },
            { minCents: 501, maxCents: null, incrementCents: 50 },
          ],
        },
      })
    ).toThrow("contiguous")
  })
})
