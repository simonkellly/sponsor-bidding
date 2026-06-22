#!/usr/bin/env bun
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { createInterface } from "node:readline/promises"
import { Writable } from "node:stream"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { getProfile, type DevProfile } from "./profiles.ts"
import {
  buildWizardEnvSpecs,
  generateEnvValues,
  parseConvexEnv,
  planEnvChanges,
  renderDryRunPlan,
  resolveNonInteractiveEnvInputs,
  updateDotenvContent,
  validateEnvValue,
  type EnvSpec,
} from "./lib/set-convex-env.ts"
import { runQuiet, runWithInput, shellErrorMessage } from "./lib/shell.ts"

interface CliOptions {
  deployment: string
  dryRun: boolean
  force: boolean
  host: DevProfile
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

function printUsage(): void {
  console.log(
    [
      "Usage: bun run set-convex-env [--host hq|standalone] [--deployment <ref>] [--dry-run] [--force]",
      "",
      "Defaults to --host hq, --deployment dev, and keeps existing Convex env vars.",
    ].join("\n")
  )
}

function parseArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {
    deployment: "dev",
    dryRun: false,
    force: false,
    host: "hq",
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === undefined) continue
    if (arg === "--deployment") {
      const value = argv[index + 1]
      if (value === undefined || value.startsWith("--")) {
        throw new Error("--deployment requires a value.")
      }
      options.deployment = value
      index += 1
    } else if (arg === "--host") {
      const value = argv[index + 1]
      if (value !== "hq" && value !== "standalone") {
        throw new Error("--host must be hq or standalone.")
      }
      options.host = value
      index += 1
    } else if (arg === "--dry-run") {
      options.dryRun = true
    } else if (arg === "--force") {
      options.force = true
    } else if (arg === "--help" || arg === "-h") {
      printUsage()
      process.exit(0)
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }
  return options
}

async function listExistingEnv(
  deployment: string,
  cwd: string
): Promise<Map<string, string>> {
  const { stdout, stderr, exitCode } = await runQuiet(
    ["bunx", "convex", "env", "list", "--deployment", deployment],
    { cwd }
  )
  if (exitCode !== 0) {
    throw new Error(shellErrorMessage(stdout, stderr))
  }
  return parseConvexEnv(stdout)
}

async function setConvexEnv(
  deployment: string,
  cwd: string,
  key: string,
  value: string
): Promise<void> {
  const { stdout, stderr, exitCode } = await runWithInput(
    ["bunx", "convex", "env", "set", "--deployment", deployment, key],
    value,
    { cwd }
  )
  if (exitCode !== 0) {
    throw new Error(shellErrorMessage(stdout, stderr))
  }
}

function createPrompt() {
  let muted = false
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk)
      callback()
    },
  })
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  })
  return {
    async question(question: string, sensitive = false): Promise<string> {
      if (!sensitive) return rl.question(question)
      process.stdout.write(question)
      muted = true
      try {
        return await rl.question("")
      } finally {
        muted = false
        process.stdout.write("\n")
      }
    },
    close(): void {
      rl.close()
    },
  }
}

async function confirm(
  rl: ReturnType<typeof createPrompt>,
  question: string
): Promise<boolean> {
  const answer = (await rl.question(`${question} [y/N] `)).trim().toLowerCase()
  return answer === "y" || answer === "yes"
}

async function promptForValue(
  rl: ReturnType<typeof createPrompt>,
  spec: EnvSpec
): Promise<string | null> {
  if (spec.kind === "generated") {
    if (spec.generatedValue === undefined) {
      throw new Error(`${spec.key} was not generated.`)
    }
    return spec.generatedValue
  }

  const defaultSuffix =
    spec.defaultValue === undefined ? "" : ` [${spec.defaultValue}]`
  const choiceSuffix =
    spec.choices === undefined ? "" : ` (${spec.choices.join("/")})`

  for (;;) {
    const raw = await rl.question(
      `${spec.key}${choiceSuffix}${defaultSuffix}: `,
      spec.sensitive === true
    )
    const value =
      raw.trim() === "" && spec.defaultValue !== undefined
        ? spec.defaultValue
        : raw.trim()
    if (value === "" && spec.optional === true) return null
    const validationError = validateEnvValue(spec, value)
    if (validationError === null) return value
    console.error(validationError)
  }
}

function updateLocalCliToken(host: DevProfile, value: string): void {
  if (host !== "hq") return
  const dotenvPath = resolve(repoRoot, ".env.local")
  const current = existsSync(dotenvPath) ? readFileSync(dotenvPath, "utf8") : ""
  writeFileSync(
    dotenvPath,
    updateDotenvContent(current, "CLI_AUTH_TOKEN", value)
  )
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  const profile = getProfile(options.host)
  const cwd = profile.convexCwd
  const setup = profile.serverEnvSetup

  if (options.dryRun) {
    console.log(renderDryRunPlan(buildWizardEnvSpecs(undefined, setup)))
    console.log("")
    console.log(`Host: ${options.host}`)
    console.log(`Target deployment: ${options.deployment}`)
    console.log(`Convex cwd: ${cwd}`)
    return
  }

  const generated = await generateEnvValues()
  const specs = buildWizardEnvSpecs(generated, setup)

  console.log(
    `Configuring ${options.host} Convex env for deployment "${options.deployment}".`
  )
  console.log("Existing Convex values will be kept unless you replace them.\n")

  const existingEnv = await listExistingEnv(options.deployment, cwd)
  const existingKeys = new Set(existingEnv.keys())
  if (existingKeys.size > 0) {
    console.log(
      `Existing keys: ${[...existingKeys].sort((a, b) => a.localeCompare(b)).join(", ")}\n`
    )
  }

  let values = new Map<string, string>()
  const replaceExistingKeys = new Set<string>()
  const interactive =
    process.stdin.isTTY && process.stdout.isTTY && process.env.CI !== "true"

  if (interactive) {
    const rl = createPrompt()
    try {
      for (const spec of specs) {
        if (existingKeys.has(spec.key) && !options.force) {
          const shouldReplace = await confirm(
            rl,
            `${spec.key} already exists. Replace it?`
          )
          if (!shouldReplace) continue
          replaceExistingKeys.add(spec.key)
        }
        const value = await promptForValue(rl, spec)
        if (value !== null) values.set(spec.key, value)
      }
    } finally {
      rl.close()
    }
  } else {
    const resolved = resolveNonInteractiveEnvInputs(
      specs,
      existingKeys,
      process.env,
      options.force
    )
    values = resolved.values
    const { missing } = resolved
    if (missing.length > 0) {
      throw new Error(
        `Missing required non-interactive inputs: ${missing.join(", ")}. ` +
          "Provide them as environment variables or configure them remotely first."
      )
    }
  }

  const plan = planEnvChanges(specs, existingKeys, {
    force: options.force,
    replaceExistingKeys,
    providedKeys: new Set(values.keys()),
  })

  for (const entry of plan) {
    if (entry.action === "skip-existing") {
      console.log(`Skipping ${entry.key} (already set).`)
      continue
    }
    const value = values.get(entry.key)
    if (value === undefined) {
      throw new Error(`Missing value for ${entry.key}.`)
    }
    await setConvexEnv(options.deployment, cwd, entry.key, value)
    console.log(`Set ${entry.key}.`)
  }

  const cliToken =
    values.get("CLI_AUTH_TOKEN") ?? existingEnv.get("CLI_AUTH_TOKEN")
  if (cliToken !== undefined) {
    updateLocalCliToken(options.host, cliToken)
    if (options.host === "hq") {
      console.log("Synchronized CLI_AUTH_TOKEN to .env.local.")
    }
  }

  if (options.host === "hq") {
    console.log(
      "\nDone. Next run: bun run auth <service> for each service you want to set up"
    )
  } else {
    console.log("\nDone. Next run: bun dev standalone")
  }
}

try {
  await main()
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`Error: ${message}`)
  process.exit(1)
}
