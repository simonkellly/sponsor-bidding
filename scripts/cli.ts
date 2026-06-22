#!/usr/bin/env bun
import { createInterface } from "node:readline/promises"
import { stdin as input, stdout as output } from "node:process"
import {
  buildClientRuntimeEnv,
  detectConfiguredProfiles,
  getProfile,
  getRepoRoot,
  isProfileConfigured,
  readLastProfile,
  seedProfileBranding,
  writeLastProfile,
  type DevProfile,
} from "./profiles.ts"
import {
  assertPreflightOrExit,
  formatDoctorReport,
  runDoctorCli,
  validateProfile,
} from "./lib/doctor.ts"
import { runInteractive, runParallelInteractive } from "./lib/shell.ts"

type SetupTarget = DevProfile | "both"

const [command, ...rest] = process.argv.slice(2)

function isInteractive(): boolean {
  return process.stdin.isTTY && process.env.CI !== "true"
}

async function promptChoice(question: string): Promise<string> {
  const rl = createInterface({ input, output })
  try {
    return await rl.question(question)
  } finally {
    rl.close()
  }
}

async function resolveSetupTarget(
  arg: string | undefined
): Promise<SetupTarget> {
  if (arg === "hq" || arg === "standalone" || arg === "both") return arg
  if (arg !== undefined) {
    throw new Error(
      `Unknown setup target: ${arg}. Use hq, standalone, or both.`
    )
  }
  if (!isInteractive()) {
    throw new Error(
      "Setup target required in non-interactive mode: bun setup hq|standalone|both"
    )
  }

  console.log("Which profile do you want to set up?\n")
  console.log("  1) HQ — full SI Headquarters stack (all integrations)")
  console.log("  2) Standalone — partner sponsorship stack only")
  console.log("  3) Both\n")
  const answer = await promptChoice("Choice [1/2/3]: ")
  if (answer.trim() === "2") return "standalone"
  if (answer.trim() === "3") return "both"
  return "hq"
}

async function setupProfile(profile: DevProfile): Promise<void> {
  const config = getProfile(profile)
  console.log(`\n=== Setting up ${config.label} ===`)
  console.log(`${config.description}\n`)

  const seeded = seedProfileBranding(profile)
  if (seeded.length > 0) {
    console.log(`Seeded branding keys into:\n  ${seeded.join("\n  ")}`)
  }

  await linkConvexOnce(profile)
  await runConvexEnvWizard(profile)

  const { issues, ok } = await validateProfile(profile, true)
  console.log(formatDoctorReport(issues))
  if (!ok) {
    throw new Error(`${profile} setup completed with validation issues.`)
  }
  console.log(`\n${config.label} is ready. Run: bun dev ${profile}`)
}

async function linkConvexOnce(profile: DevProfile): Promise<void> {
  const config = getProfile(profile)
  if (isProfileConfigured(profile)) {
    console.log(`Convex already linked for ${profile}.`)
    return
  }
  if (!isInteractive()) {
    throw new Error(
      `Convex is not linked for ${profile}. Link locally once in ${config.convexCwd}.`
    )
  }

  console.log(`Linking Convex for ${profile} (convex dev --once)...`)
  const exitCode = await runInteractive(["bunx", "convex", "dev", "--once"], {
    cwd: config.convexCwd,
  })
  if (exitCode !== 0) {
    throw new Error(`convex dev --once failed for ${profile}.`)
  }
  if (!isProfileConfigured(profile)) {
    throw new Error(
      `Expected backend env at ${config.backendEnvFile} after convex dev --once.`
    )
  }
}

async function runConvexEnvWizard(profile: DevProfile): Promise<void> {
  const exitCode = await runInteractive(
    ["bun", "scripts/set-convex-env.ts", "--host", profile],
    { cwd: getRepoRoot() }
  )
  if (exitCode !== 0) {
    throw new Error(`set-convex-env failed for ${profile}.`)
  }
}

async function runSetup(target: SetupTarget): Promise<void> {
  const profiles: DevProfile[] =
    target === "both" ? ["hq", "standalone"] : [target]
  for (const profile of profiles) {
    await setupProfile(profile)
  }
}

async function resolveDevProfile(arg: string | undefined): Promise<DevProfile> {
  if (arg === "hq" || arg === "standalone") return arg
  if (arg !== undefined) {
    throw new Error(`Unknown dev profile: ${arg}. Use hq or standalone.`)
  }

  const last = readLastProfile()
  if (last !== null) return last

  const configured = detectConfiguredProfiles()
  if (configured.length === 1) {
    const only = configured.at(0)
    if (only !== undefined) return only
  }

  if (!isInteractive()) {
    throw new Error(
      "Dev profile required in non-interactive mode: bun dev hq|standalone"
    )
  }

  console.log("Which stack do you want to start?\n")
  console.log("  1) HQ\n  2) Standalone\n")
  return (await promptChoice("Choice [1/2]: ")).trim() === "2"
    ? "standalone"
    : "hq"
}

async function runDev(profile: DevProfile): Promise<number> {
  assertPreflightOrExit(profile)
  writeLastProfile(profile)

  const config = getProfile(profile)
  console.log(`${config.label}: ${config.description}\n`)
  for (const process of config.processes) {
    console.log(`  ${process.name}: ${process.command.join(" ")}`)
  }
  console.log("")

  return runParallelInteractive(
    config.processes.map((process) => ({
      command: process.command,
      cwd: process.cwd,
      env:
        process.envTarget === "backend"
          ? undefined
          : buildClientRuntimeEnv(profile, process.envTarget),
    }))
  )
}

function printUsage(): void {
  console.log(
    [
      "SI Headquarters developer CLI",
      "",
      "  bun setup [hq|standalone|both]   Interactive, idempotent onboarding",
      "  bun dev [hq|standalone]          Start a dev stack (last-used default)",
      "  bun doctor [--profile …] [--remote]",
      "",
      "Advanced: set-convex-env, auth, dev:frontend, dev:backend",
    ].join("\n")
  )
}

async function main(): Promise<void> {
  if (command === undefined || command === "--help" || command === "-h") {
    printUsage()
    return
  }

  if (command === "setup") {
    await runSetup(await resolveSetupTarget(rest[0]))
    return
  }

  if (command === "dev") {
    process.exit(await runDev(await resolveDevProfile(rest[0])))
  }

  if (command === "doctor") {
    process.exit(await runDoctorCli(rest))
  }

  throw new Error(`Unknown command: ${command}. Run bun setup --help.`)
}

try {
  await main()
} catch (error) {
  console.error(
    `Error: ${error instanceof Error ? error.message : String(error)}`
  )
  process.exit(1)
}
