import { describe, expect, test } from "vitest"
import {
  buildSponsorOtpEmail,
  resolveSponsorAuthSecret,
  trimTrailingSlash,
  uniqueOrigins,
} from "./sponsorAuth"

describe("trimTrailingSlash", () => {
  test("removes trailing slash", () => {
    expect(trimTrailingSlash("https://example.com/")).toBe(
      "https://example.com"
    )
  })

  test("leaves strings without trailing slash unchanged", () => {
    expect(trimTrailingSlash("https://example.com")).toBe("https://example.com")
  })
})

describe("uniqueOrigins", () => {
  test("deduplicates identical origins", () => {
    expect(
      uniqueOrigins(["https://a.com", "https://a.com", "https://b.com"])
    ).toEqual(["https://a.com", "https://b.com"])
  })
})

describe("resolveSponsorAuthSecret", () => {
  test("returns SPONSOR_BETTER_AUTH_SECRET when set and long enough", () => {
    expect(
      resolveSponsorAuthSecret(false, {
        SPONSOR_BETTER_AUTH_SECRET: "a".repeat(32),
        BETTER_AUTH_SECRET: "b".repeat(32),
      })
    ).toBe("a".repeat(32))
  })

  test("throws when requireConfiguredSecret is true and no valid secret", () => {
    expect(() =>
      resolveSponsorAuthSecret(true, {
        SPONSOR_BETTER_AUTH_SECRET: undefined,
        BETTER_AUTH_SECRET: undefined,
      })
    ).toThrow("Missing BETTER_AUTH_SECRET")
  })
})

describe("buildSponsorOtpEmail", () => {
  test("builds sign-in email with correct subject", async () => {
    const result = await buildSponsorOtpEmail({
      email: "user@example.com",
      otp: "654321",
      type: "sign-in",
      portalLoginUrl: "https://sponsor.example.com/login",
      senderAddress: "sponsorship@speedcubingireland.com",
    })
    expect(result.subject).toBe(
      "Speedcubing Ireland Sponsor Portal sign-in code"
    )
  })

  test("includes OTP in both plain text and HTML body", async () => {
    const result = await buildSponsorOtpEmail({
      email: "user@example.com",
      otp: "987654",
      type: "sign-in",
      portalLoginUrl: "https://sponsor.example.com/login",
      senderAddress: "sponsorship@speedcubingireland.com",
    })
    expect(result.plainTextBody).toContain("987654")
    expect(result.htmlBody).toContain("987654")
  })
})
