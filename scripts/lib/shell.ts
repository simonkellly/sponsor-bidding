import { $ } from "bun"

function withEnv(
  runtimeEnv?: Record<string, string>
): Record<string, string | undefined> {
  if (runtimeEnv === undefined) return process.env
  return { ...process.env, ...runtimeEnv }
}

function splitCommand(command: readonly string[]): {
  bin: string
  args: string[]
} {
  const [bin, ...args] = command
  if (bin === undefined) {
    throw new Error("Command cannot be empty.")
  }
  return { bin, args }
}

export function shellErrorMessage(stdout: string, stderr: string): string {
  const message = stderr.trim()
  return message === "" ? stdout.trim() : message
}

/** Inherited stdio — for dev servers and interactive wizards. */
export async function runInteractive(
  command: readonly string[],
  options: {
    cwd: string
    env?: Record<string, string>
    signal?: AbortSignal
  }
): Promise<number> {
  const { bin, args } = splitCommand(command)
  const process = Bun.spawn([bin, ...args], {
    cwd: options.cwd,
    env: withEnv(options.env),
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    signal: options.signal,
  })
  return process.exited
}

/** Captured output — for programmatic CLI calls. */
export async function runQuiet(
  command: readonly string[],
  options: { cwd: string; env?: Record<string, string> }
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const { bin, args } = splitCommand(command)
  const result = await $`${bin} ${args}`
    .cwd(options.cwd)
    .env(withEnv(options.env))
    .quiet()
    .nothrow()
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  }
}

/** Captured output with string stdin (e.g. `convex env set`). */
export async function runWithInput(
  command: readonly string[],
  input: string,
  options: { cwd: string }
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const { bin, args } = splitCommand(command)
  const result = await $`${bin} ${args} < ${new Blob([input])}`
    .cwd(options.cwd)
    .env(process.env)
    .quiet()
    .nothrow()
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  }
}

export async function runParallelInteractive(
  commands: readonly {
    command: readonly string[]
    cwd: string
    env?: Record<string, string>
  }[]
): Promise<number> {
  const controller = new AbortController()
  let firstExitCode: number | undefined
  const exitCodes = await Promise.all(
    commands.map(async (spec) => {
      const exitCode = await runInteractive(spec.command, {
        cwd: spec.cwd,
        env: spec.env,
        signal: controller.signal,
      })
      if (firstExitCode === undefined) {
        firstExitCode = exitCode
        controller.abort()
      }
      return exitCode
    })
  )
  return firstExitCode ?? exitCodes.find((code) => code !== 0) ?? 0
}
