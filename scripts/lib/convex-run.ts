import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { runQuiet, shellErrorMessage } from "./shell.ts"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..")

export type ConvexArgs = Record<string, string | undefined>

export async function convexRun<T>(
  functionPath: string,
  args: ConvexArgs
): Promise<T> {
  const filteredArgs = Object.fromEntries(
    Object.entries(args).filter(
      (entry): entry is [string, string] => entry[1] !== undefined
    )
  )
  const prod =
    process.env.CONVEX_PROD === "1" || process.env.CONVEX_PROD === "true"

  const { stdout, stderr, exitCode } = await runQuiet(
    [
      "bunx",
      "convex",
      "run",
      ...(prod ? ["--prod"] : []),
      functionPath,
      JSON.stringify(filteredArgs),
    ],
    { cwd: repoRoot }
  )

  if (exitCode !== 0) {
    throw new Error(shellErrorMessage(stdout, stderr))
  }

  // oxlint-disable-next-line typescript/consistent-type-assertions -- convex run stdout
  return JSON.parse(stdout.trim()) as T
}
