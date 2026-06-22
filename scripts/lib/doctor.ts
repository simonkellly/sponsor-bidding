import { existsSync, readFileSync } from "node:fs"
import { resolve as resolvePath } from "node:path"
import {
  assertDistinctBackends,
  buildClientRuntimeEnv,
  detectConfiguredProfiles,
  getProfile,
  getRepoRoot,
  isProfileConfigured,
  parseBackendEnv,
  type DevProfile,
} from "../profiles.ts"
import { parseDotenv } from "./dotenv.ts"
import { parseConvexEnv } from "./set-convex-env.ts"
import { runQuiet, shellErrorMessage } from "./shell.ts"

export type DoctorScope = DevProfile | "all"

export interface DoctorIssue {
  readonly level: "error" | "warn"
  readonly message: string
  readonly fix?: string
}

export function runDoctor(scope: DoctorScope): DoctorIssue[] {
  const repoRoot = getRepoRoot()
  const configured =
    scope === "all"
      ? detectConfiguredProfiles()
      : isProfileConfigured(scope)
        ? [scope]
        : []

  if (configured.length === 0) {
    return [
      {
        level: "warn",
        message: "No configured dev profiles detected.",
        fix: "Run bun setup hq and/or bun setup standalone.",
      },
    ]
  }

  const issues: DoctorIssue[] = []
  const portalBypass = resolvePath(repoRoot, "apps/sponsor-portal/.env")
  if (existsSync(portalBypass)) {
    issues.push({
      level: "warn",
      message:
        "apps/sponsor-portal/.env bypasses Vite modes — use .env.hq.local / .env.standalone.local for branding instead.",
      fix: "Remove or rename apps/sponsor-portal/.env.",
    })
  }

  if (configured.includes("hq") && configured.includes("standalone")) {
    try {
      assertDistinctBackends("hq", "standalone")
    } catch (error) {
      issues.push({
        level: "error",
        message: error instanceof Error ? error.message : String(error),
        fix: "Re-link standalone with bun setup standalone.",
      })
    }
  }

  for (const profile of configured) {
    issues.push(...checkProfile(profile, repoRoot))
  }
  return issues
}

function checkProfile(profile: DevProfile, repoRoot: string): DoctorIssue[] {
  const config = getProfile(profile)
  const rel = (path: string) => path.replace(`${repoRoot}/`, "")

  if (!existsSync(config.backendEnvFile)) {
    return [
      {
        level: "error",
        message: `${profile}: missing backend env ${rel(config.backendEnvFile)}.`,
        fix: `Run bun setup ${profile}.`,
      },
    ]
  }

  if (parseBackendEnv(readFileSync(config.backendEnvFile, "utf8")) === null) {
    return [
      {
        level: "error",
        message: `${profile}: backend env is missing VITE_CONVEX_URL (and derivable site URL).`,
        fix: `Run convex dev --once in ${rel(config.convexCwd)}.`,
      },
    ]
  }

  const issues: DoctorIssue[] = []
  for (const target of ["portal", "standalone-admin"] as const) {
    if (target === "standalone-admin" && profile !== "standalone") continue
    try {
      buildClientRuntimeEnv(profile, target)
    } catch (error) {
      issues.push({
        level: "error",
        message: error instanceof Error ? error.message : String(error),
        fix: `Run bun setup ${profile}.`,
      })
    }
  }

  if (!existsSync(config.portalBrandingFile)) {
    issues.push({
      level: "warn",
      message: `${profile}: portal branding file missing (${rel(config.portalBrandingFile)}).`,
      fix: `Run bun setup ${profile} to seed branding defaults.`,
    })
  }

  return issues
}

export async function runDoctorRemote(
  profile: DevProfile
): Promise<DoctorIssue[]> {
  const config = getProfile(profile)
  const requiredKeys = config.serverEnvSetup
    .filter((spec) => spec.optional !== true)
    .map((spec) => spec.key)

  const { stdout, stderr, exitCode } = await runQuiet(
    ["bunx", "convex", "env", "list", "--deployment", "dev"],
    { cwd: config.convexCwd }
  )

  if (exitCode !== 0) {
    return [
      {
        level: "error",
        message: `${profile}: convex env list failed: ${shellErrorMessage(stdout, stderr)}`,
        fix: "Ensure you are logged in to Convex and the deployment is linked.",
      },
    ]
  }

  const remoteEnv = parseConvexEnv(stdout)
  const issues: DoctorIssue[] = requiredKeys
    .filter((key) => !remoteEnv.has(key))
    .map((key) => ({
      level: "error",
      message: `${profile}: Convex deployment missing server env ${key}.`,
      fix: `Run bun run set-convex-env --host ${profile}.`,
    }))

  if (profile === "hq") {
    const remoteToken = remoteEnv.get("CLI_AUTH_TOKEN")
    const localToken = existsSync(config.backendEnvFile)
      ? parseDotenv(readFileSync(config.backendEnvFile, "utf8")).get(
          "CLI_AUTH_TOKEN"
        )
      : undefined
    if (remoteToken !== undefined && localToken !== remoteToken) {
      issues.push({
        level: "error",
        message: "hq: local and remote CLI_AUTH_TOKEN values do not match.",
        fix: "Run bun run set-convex-env --host hq to synchronize them.",
      })
    }
  }

  return issues
}

export async function validateProfile(
  profile: DevProfile,
  remote: boolean
): Promise<{ issues: DoctorIssue[]; ok: boolean }> {
  const issues = runDoctor(profile)
  if (remote) {
    issues.push(...(await runDoctorRemote(profile)))
  }
  return { issues, ok: doctorExitCode(issues) === 0 }
}

export function assertPreflightOrExit(profile: DevProfile): void {
  const issues = runDoctor(profile)
  if (doctorExitCode(issues) === 0) return
  console.error(formatDoctorReport(issues))
  console.error(`\nFix the issues above, then run: bun setup ${profile}`)
  process.exit(1)
}

export function formatDoctorReport(issues: readonly DoctorIssue[]): string {
  if (issues.length === 0) return "All checks passed."
  const lines = ["Found issues:", ""]
  for (const issue of issues) {
    lines.push(
      `${issue.level === "error" ? "ERROR" : "WARN"}: ${issue.message}`
    )
    if (issue.fix !== undefined) lines.push(`  fix: ${issue.fix}`)
  }
  return lines.join("\n")
}

export function doctorExitCode(issues: readonly DoctorIssue[]): number {
  return issues.some((issue) => issue.level === "error") ? 1 : 0
}

function resolveScope(scope: DoctorScope | "auto"): DoctorScope | "none" {
  if (scope !== "auto") return scope
  const configured = detectConfiguredProfiles()
  if (configured.length === 1) return configured[0] ?? "none"
  if (configured.length > 1) return "all"
  return "none"
}

export async function runDoctorCli(argv: readonly string[]): Promise<number> {
  let scope: DoctorScope | "auto" = "auto"
  let remote = false

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: bun doctor [--profile hq|standalone|all|auto] [--remote]",
          "",
          "Default (--profile auto): validate only configured profiles.",
          "--remote: also check Convex server env via convex env list.",
        ].join("\n")
      )
      process.exit(0)
    }
    if (arg === "--remote") {
      remote = true
      continue
    }
    if (arg === "--profile") {
      const value = argv[index + 1]
      if (
        value !== "hq" &&
        value !== "standalone" &&
        value !== "all" &&
        value !== "auto"
      ) {
        throw new Error("--profile must be hq, standalone, all, or auto.")
      }
      scope = value
      index += 1
      continue
    }
    throw new Error(`Unknown option: ${String(arg)}`)
  }

  const resolved = resolveScope(scope)
  if (resolved === "none") {
    console.log(
      formatDoctorReport([
        {
          level: "warn",
          message: "No configured dev profiles detected.",
          fix: "Run bun setup hq and/or bun setup standalone.",
        },
      ])
    )
    return 0
  }

  const issues = runDoctor(resolved)
  if (remote) {
    const profiles =
      resolved === "all"
        ? (["hq", "standalone"] as const).filter((profile) =>
            existsSync(getProfile(profile).backendEnvFile)
          )
        : [resolved]
    for (const profile of profiles) {
      issues.push(...(await runDoctorRemote(profile)))
    }
  }

  console.log(formatDoctorReport(issues))
  return doctorExitCode(issues)
}
