import { describe, expect, test } from "vitest"
import { MAX_TEXT_LENGTH, normalizeOptionalText, sanitizeText } from "./text"

describe("sanitizeText", () => {
  test("trims whitespace", () => {
    expect(sanitizeText("  Acme Ltd  ")).toBe("Acme Ltd")
  })

  test("strips angle brackets", () => {
    expect(sanitizeText("<script>alert(1)</script>")).toBe(
      "scriptalert(1)/script"
    )
  })

  test("caps length", () => {
    expect(sanitizeText("a".repeat(MAX_TEXT_LENGTH + 5))).toHaveLength(
      MAX_TEXT_LENGTH
    )
  })

  test("returns empty string for nullish input", () => {
    expect(sanitizeText(null)).toBe("")
    expect(sanitizeText(undefined)).toBe("")
  })
})

describe("normalizeOptionalText", () => {
  test("returns undefined for empty input", () => {
    expect(normalizeOptionalText("   ")).toBeUndefined()
    expect(normalizeOptionalText(undefined)).toBeUndefined()
  })

  test("returns sanitized text when present", () => {
    expect(normalizeOptionalText(" https://example.com/avatar.png ")).toBe(
      "https://example.com/avatar.png"
    )
  })
})
