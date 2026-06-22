import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { z } from "zod"
import { REQUIRED_ENV_SETUP, type EnvSetupSpec } from "../convex/envConfig.ts"
import { STANDALONE_REQUIRED_ENV_SETUP } from "./env/standaloneEnvConfig.ts"
import {
  mergeExampleIntoTarget,
  parseDotenv,
  readDotenvFile,
  CLI_MANAGED_KEYS,
} from "./lib/dotenv.ts"

export type DevProfile = "hq" | "standalone"

export { CLI_MANAGED_KEYS }

const cliManagedKeys = new Set<string>(CLI_MANAGED_KEYS)
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const stateFile = resolve(repoRoot, ".si-dev/state.json")

export type EnvTarget =
  | "backend"
  | "hq-frontend"
  | "portal"
  | "standalone-admin"

export interface ProfileProcess {
  readonly name: string
  readonly cwd: string
  readonly command: readonly string[]
  readonly envTarget: EnvTarget
}

export interface Profile {
  readonly label: string
  readonly description: string
  readonly convexCwd: string
  readonly backendEnvFile: string
  readonly portalBrandingFile: string
  readonly portalExampleFile: string
  readonly adminBrandingFile?: string
  readonly adminExampleFile?: string
  readonly serverEnvSetup: readonly EnvSetupSpec[]
  readonly processes: readonly ProfileProcess[]
}

export interface BackendEnv {
  readonly convexDeployment?: string
  readonly convexUrl: string
  readonly convexSiteUrl: string
}

export const PROFILES: Record<DevProfile, Profile> = {
  hq: {
    label: "HQ",
    description: "Speedcubing Ireland Headquarters + sponsor portal",
    convexCwd: repoRoot,
    backendEnvFile: resolve(repoRoot, ".env.local"),
    portalBrandingFile: resolve(repoRoot, "apps/sponsor-portal/.env.hq.local"),
    portalExampleFile: resolve(repoRoot, "apps/sponsor-portal/.env.hq.example"),
    serverEnvSetup: REQUIRED_ENV_SETUP,
    processes: [
      {
        name: "backend",
        cwd: repoRoot,
        command: ["bunx", "convex", "dev"],
        envTarget: "backend",
      },
      {
        name: "frontend",
        cwd: repoRoot,
        command: ["bunx", "vite", "--port", "5173"],
        envTarget: "hq-frontend",
      },
      {
        name: "portal",
        cwd: resolve(repoRoot, "apps/sponsor-portal"),
        command: ["bunx", "vite", "--port", "5174", "--mode", "hq"],
        envTarget: "portal",
      },
    ],
  },
  standalone: {
    label: "Standalone",
    description: "Partner standalone admin + sponsor portal",
    convexCwd: resolve(repoRoot, "apps/standalone-sponsor"),
    backendEnvFile: resolve(repoRoot, "apps/standalone-sponsor/.env.local"),
    portalBrandingFile: resolve(
      repoRoot,
      "apps/sponsor-portal/.env.standalone.local"
    ),
    portalExampleFile: resolve(
      repoRoot,
      "apps/sponsor-portal/.env.standalone.example"
    ),
    adminBrandingFile: resolve(repoRoot, "apps/standalone-sponsor/.env.local"),
    adminExampleFile: resolve(repoRoot, "apps/standalone-sponsor/.env.example"),
    serverEnvSetup: STANDALONE_REQUIRED_ENV_SETUP,
    processes: [
      {
        name: "backend",
        cwd: resolve(repoRoot, "apps/standalone-sponsor"),
        command: ["bunx", "convex", "dev"],
        envTarget: "backend",
      },
      {
        name: "admin",
        cwd: resolve(repoRoot, "apps/standalone-sponsor"),
        command: ["bunx", "vite", "--port", "5175"],
        envTarget: "standalone-admin",
      },
      {
        name: "portal",
        cwd: resolve(repoRoot, "apps/sponsor-portal"),
        command: ["bunx", "vite", "--port", "5174", "--mode", "standalone"],
        envTarget: "portal",
      },
    ],
  },
}

export function getProfile(profile: DevProfile): Profile {
  return PROFILES[profile]
}

export function getRepoRoot(): string {
  return repoRoot
}

export function normalizeConvexUrl(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

export function deriveSiteUrlFromCloudUrl(cloudUrl: string): string | null {
  const normalized = normalizeConvexUrl(cloudUrl)
  if (!normalized.endsWith(".convex.cloud")) return null
  return `${normalized.slice(0, -".convex.cloud".length)}.convex.site`
}

export function parseBackendEnv(content: string): BackendEnv | null {
  const values = parseDotenv(content)
  const convexUrl = values.get("VITE_CONVEX_URL")?.trim()
  if (convexUrl === undefined || convexUrl.length === 0) return null

  let convexSiteUrl = values.get("VITE_CONVEX_SITE_URL")?.trim()
  if (convexSiteUrl === undefined || convexSiteUrl.length === 0) {
    const derived = deriveSiteUrlFromCloudUrl(convexUrl)
    if (derived === null) return null
    convexSiteUrl = derived
  }

  return {
    convexDeployment: values.get("CONVEX_DEPLOYMENT")?.trim(),
    convexUrl: normalizeConvexUrl(convexUrl),
    convexSiteUrl: normalizeConvexUrl(convexSiteUrl),
  }
}

function readEnvFile(path: string): string | null {
  return existsSync(path) ? readFileSync(path, "utf8") : null
}

export function readBackendEnv(profile: DevProfile): BackendEnv | null {
  const file = getProfile(profile).backendEnvFile
  const content = readEnvFile(file)
  return content === null ? null : parseBackendEnv(content)
}

export function isProfileConfigured(profile: DevProfile): boolean {
  const content = readEnvFile(getProfile(profile).backendEnvFile)
  return content !== null && parseBackendEnv(content) !== null
}

export function detectConfiguredProfiles(): DevProfile[] {
  const profiles: DevProfile[] = []
  if (isProfileConfigured("hq")) profiles.push("hq")
  if (isProfileConfigured("standalone")) profiles.push("standalone")
  return profiles
}

export function assertDistinctBackends(
  left: DevProfile,
  right: DevProfile
): void {
  const leftEnv = readBackendEnv(left)
  const rightEnv = readBackendEnv(right)
  if (leftEnv === null || rightEnv === null) return
  if (leftEnv.convexUrl === rightEnv.convexUrl) {
    throw new Error(
      `${left} and ${right} share the same VITE_CONVEX_URL (${leftEnv.convexUrl}). ` +
        "Each profile must use a separate Convex backend."
    )
  }
}

function brandingFile(
  profile: DevProfile,
  target: EnvTarget
): string | undefined {
  const config = getProfile(profile)
  if (target === "portal") return config.portalBrandingFile
  if (target === "standalone-admin") return config.adminBrandingFile
  if (target === "hq-frontend") return config.backendEnvFile
  return undefined
}

function readBranding(path: string | undefined): Record<string, string> {
  const values = path === undefined ? null : readDotenvFile(path)
  if (values === null) return {}
  const branding: Record<string, string> = {}
  for (const [key, value] of values) {
    if (!cliManagedKeys.has(key)) branding[key] = value
  }
  return branding
}

export function buildClientRuntimeEnv(
  profile: DevProfile,
  target: EnvTarget
): Record<string, string> {
  const backend = readBackendEnv(profile)
  if (backend === null) {
    throw new Error(
      `${profile}: backend env is not configured. Run bun setup ${profile}.`
    )
  }

  const env: Record<string, string> = {}
  if (target !== "backend") {
    env.VITE_CONVEX_URL = backend.convexUrl
    if (target !== "standalone-admin") {
      env.VITE_CONVEX_SITE_URL = backend.convexSiteUrl
    }
  }
  Object.assign(env, readBranding(brandingFile(profile, target)))
  return env
}

/** Test helper — builds runtime env from explicit file paths. */
export function buildClientRuntimeEnvFromPaths(options: {
  readonly backendEnvFile: string
  readonly brandingFile?: string
  readonly target: EnvTarget
}): Record<string, string> {
  const content = readEnvFile(options.backendEnvFile)
  if (content === null) {
    throw new Error(`Backend env file not found: ${options.backendEnvFile}`)
  }
  const backend = parseBackendEnv(content)
  if (backend === null) {
    throw new Error(
      `Backend env is missing VITE_CONVEX_URL: ${options.backendEnvFile}`
    )
  }

  const env: Record<string, string> = {}
  if (options.target !== "backend") {
    env.VITE_CONVEX_URL = backend.convexUrl
    if (options.target !== "standalone-admin") {
      env.VITE_CONVEX_SITE_URL = backend.convexSiteUrl
    }
  }
  Object.assign(env, readBranding(options.brandingFile))
  return env
}

const lastProfileSchema = z.object({
  lastProfile: z.enum(["hq", "standalone"]).optional(),
})

export function readLastProfile(): DevProfile | null {
  if (!existsSync(stateFile)) return null
  try {
    return (
      lastProfileSchema.parse(JSON.parse(readFileSync(stateFile, "utf8")))
        .lastProfile ?? null
    )
  } catch {
    return null
  }
}

export function writeLastProfile(profile: DevProfile): void {
  mkdirSync(dirname(stateFile), { recursive: true })
  writeFileSync(
    stateFile,
    `${JSON.stringify({ lastProfile: profile }, null, 2)}\n`
  )
}

export function seedProfileBranding(profile: DevProfile): string[] {
  const config = getProfile(profile)
  const seeded: string[] = []

  if (
    mergeExampleIntoTarget(config.portalExampleFile, config.portalBrandingFile)
      .changed
  ) {
    seeded.push(config.portalBrandingFile)
  }

  if (
    profile === "standalone" &&
    config.adminExampleFile !== undefined &&
    config.adminBrandingFile !== undefined &&
    mergeExampleIntoTarget(config.adminExampleFile, config.adminBrandingFile)
      .changed
  ) {
    seeded.push(config.adminBrandingFile)
  }

  return seeded
}
