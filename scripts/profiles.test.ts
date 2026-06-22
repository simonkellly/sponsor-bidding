import { describe, expect, test } from "vitest"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import {
  assertDistinctBackends,
  buildClientRuntimeEnvFromPaths,
  deriveSiteUrlFromCloudUrl,
  normalizeConvexUrl,
  parseBackendEnv,
} from "./profiles.ts"
import {
  mergeDotenvContent,
  mergeExampleIntoTarget,
  parseDotenv,
} from "./lib/dotenv.ts"

describe("parseBackendEnv", () => {
  test("parses cloud deployment URLs", () => {
    const parsed = parseBackendEnv(`
CONVEX_DEPLOYMENT=dev:example
VITE_CONVEX_URL=https://example.convex.cloud
VITE_CONVEX_SITE_URL=https://example.convex.site
`)
    expect(parsed).toEqual({
      convexDeployment: "dev:example",
      convexUrl: "https://example.convex.cloud",
      convexSiteUrl: "https://example.convex.site",
    })
  })

  test("derives site URL from cloud URL when missing", () => {
    const parsed = parseBackendEnv(`
VITE_CONVEX_URL=https://example.convex.cloud
`)
    expect(parsed?.convexSiteUrl).toBe("https://example.convex.site")
  })

  test("requires explicit site URL for local deployments", () => {
    expect(
      parseBackendEnv(`
VITE_CONVEX_URL=http://127.0.0.1:3210
`)
    ).toBeNull()
  })
})

describe("buildClientRuntimeEnvFromPaths", () => {
  test("injects deployment URLs and branding for portal", () => {
    const dir = mkdtempSync(join(tmpdir(), "si-runtime-env-"))
    try {
      const backendPath = join(dir, ".env.local")
      const brandingPath = join(dir, "portal.local")
      writeFileSync(
        backendPath,
        [
          "CONVEX_DEPLOYMENT=dev:example",
          "VITE_CONVEX_URL=https://example.convex.cloud",
          "VITE_CONVEX_SITE_URL=https://example.convex.site",
        ].join("\n")
      )
      writeFileSync(
        brandingPath,
        [
          "VITE_ORGANISATION_NAME=Test Org",
          "VITE_SPONSOR_SUPPORT_EMAIL=help@test.org",
          "VITE_CONVEX_URL=https://stale.convex.cloud",
        ].join("\n")
      )

      const env = buildClientRuntimeEnvFromPaths({
        backendEnvFile: backendPath,
        brandingFile: brandingPath,
        target: "portal",
      })

      expect(env.VITE_CONVEX_URL).toBe("https://example.convex.cloud")
      expect(env.VITE_CONVEX_SITE_URL).toBe("https://example.convex.site")
      expect(env.VITE_ORGANISATION_NAME).toBe("Test Org")
      expect(env.VITE_SPONSOR_SUPPORT_EMAIL).toBe("help@test.org")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("standalone admin omits site URL", () => {
    const dir = mkdtempSync(join(tmpdir(), "si-runtime-env-admin-"))
    try {
      const backendPath = join(dir, ".env.local")
      writeFileSync(
        backendPath,
        [
          "VITE_CONVEX_URL=https://example.convex.cloud",
          "VITE_CONVEX_SITE_URL=https://example.convex.site",
          "VITE_ORGANISATION_NAME=Admin Org",
        ].join("\n")
      )

      const env = buildClientRuntimeEnvFromPaths({
        backendEnvFile: backendPath,
        brandingFile: backendPath,
        target: "standalone-admin",
      })

      expect(env.VITE_CONVEX_URL).toBe("https://example.convex.cloud")
      expect(env.VITE_CONVEX_SITE_URL).toBeUndefined()
      expect(env.VITE_ORGANISATION_NAME).toBe("Admin Org")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("dotenv merge", () => {
  test("merge preserves existing values with onlyMissing", () => {
    const merged = mergeDotenvContent(
      "VITE_ORGANISATION_NAME=Existing\nVITE_CONVEX_URL=https://old.convex.cloud\n",
      "VITE_ORGANISATION_NAME=Example\nVITE_SPONSOR_SUPPORT_EMAIL=support@example.org\n",
      { onlyMissing: true }
    )
    expect(parseDotenv(merged).get("VITE_ORGANISATION_NAME")).toBe("Existing")
    expect(parseDotenv(merged).get("VITE_SPONSOR_SUPPORT_EMAIL")).toBe(
      "support@example.org"
    )
  })

  test("mergeExampleIntoTarget uses temp files", () => {
    const dir = mkdtempSync(join(tmpdir(), "si-env-test-"))
    try {
      const example = join(dir, ".env.example")
      const target = join(dir, ".env.local")
      writeFileSync(
        example,
        "VITE_ORGANISATION_NAME=From Example\nVITE_CONVEX_URL=https://placeholder.convex.cloud\n"
      )
      writeFileSync(
        target,
        "VITE_CONVEX_URL=https://real.convex.cloud\nVITE_CONVEX_SITE_URL=https://real.convex.site\n"
      )

      const result = mergeExampleIntoTarget(example, target)
      expect(result.keysAdded).toContain("VITE_ORGANISATION_NAME")
      expect(
        parseDotenv(readFileSync(target, "utf8")).get("VITE_CONVEX_URL")
      ).toBe("https://real.convex.cloud")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("normalizeConvexUrl", () => {
  test("strips trailing slashes", () => {
    expect(normalizeConvexUrl("https://example.convex.cloud/")).toBe(
      "https://example.convex.cloud"
    )
  })
})

describe("deriveSiteUrlFromCloudUrl", () => {
  test("maps cloud to site", () => {
    expect(deriveSiteUrlFromCloudUrl("https://foo.convex.cloud")).toBe(
      "https://foo.convex.site"
    )
  })
})

describe("assertDistinctBackends", () => {
  test("no-op when one profile backend env is missing", () => {
    expect(() => {
      assertDistinctBackends("hq", "standalone")
    }).not.toThrow()
  })
})
