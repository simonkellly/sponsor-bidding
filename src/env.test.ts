import { describe, expect, test } from "vitest"
import { createClientEnv, type ClientRuntimeEnv } from "@/env.schema"

function validEnv(overrides: Partial<ClientRuntimeEnv> = {}): ClientRuntimeEnv {
  return {
    VITE_CONVEX_URL: "https://example.convex.cloud",
    VITE_CONVEX_SITE_URL: "https://example.convex.site",
    ...overrides,
  }
}

describe("client env", () => {
  test("parses client URLs", () => {
    const env = createClientEnv(validEnv())

    expect(env.VITE_CONVEX_URL).toBe("https://example.convex.cloud")
  })

  test("rejects invalid urls", () => {
    expect(() =>
      createClientEnv(validEnv({ VITE_CONVEX_URL: "not-a-url" }))
    ).toThrow("Invalid environment variables")
  })
})
