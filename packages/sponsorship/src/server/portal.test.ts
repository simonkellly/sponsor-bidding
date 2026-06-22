import { ConvexError } from "convex/values"
import { describe, expect, test } from "vitest"
import { isExpectedSponsorAccessError } from "./portal"

describe("isExpectedSponsorAccessError", () => {
  test("only treats authentication and authorization errors as expected", () => {
    expect(
      isExpectedSponsorAccessError(
        new ConvexError({ code: "UNAUTHENTICATED", message: "expired" })
      )
    ).toBe(true)
    expect(
      isExpectedSponsorAccessError(
        new ConvexError({ code: "FORBIDDEN", message: "disabled" })
      )
    ).toBe(true)
    expect(
      isExpectedSponsorAccessError(
        new ConvexError({ code: "INTERNAL_ERROR", message: "broken" })
      )
    ).toBe(false)
    expect(isExpectedSponsorAccessError(new Error("network failure"))).toBe(
      false
    )
  })
})
