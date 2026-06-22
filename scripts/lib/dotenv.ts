import { existsSync, readFileSync, writeFileSync } from "node:fs"

export const CLI_MANAGED_KEYS = [
  "CONVEX_DEPLOYMENT",
  "VITE_CONVEX_URL",
  "VITE_CONVEX_SITE_URL",
] as const

export interface MergeDotenvOptions {
  readonly skipKeys?: ReadonlySet<string>
  readonly onlyMissing?: boolean
}

export function parseDotenv(content: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === "" || trimmed.startsWith("#")) continue
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(trimmed)
    if (match === null) continue
    const [, key, rawValue] = match
    if (key === undefined || rawValue === undefined) continue
    values.set(key, stripQuotes(rawValue.trim()))
  }
  return values
}

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1)
  }
  return value
}

export function mergeDotenvMaps(
  base: ReadonlyMap<string, string>,
  overlay: ReadonlyMap<string, string>,
  options?: MergeDotenvOptions
): Map<string, string> {
  const skipKeys = options?.skipKeys ?? new Set<string>()
  const onlyMissing = options?.onlyMissing === true
  const merged = new Map(base)

  for (const [key, value] of overlay) {
    if (skipKeys.has(key)) continue
    if (onlyMissing && merged.has(key)) continue
    merged.set(key, value)
  }

  return merged
}

export function serializeDotenv(values: ReadonlyMap<string, string>): string {
  return [...values.entries()]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n")
    .concat("\n")
}

export function mergeDotenvContent(
  baseContent: string,
  overlayContent: string,
  options?: MergeDotenvOptions
): string {
  const merged = mergeDotenvMaps(
    parseDotenv(baseContent),
    parseDotenv(overlayContent),
    options
  )
  return serializeDotenv(merged)
}

export function mergeExampleIntoTarget(
  examplePath: string,
  targetPath: string,
  options?: MergeDotenvOptions
): { changed: boolean; keysAdded: string[] } {
  if (!existsSync(examplePath)) {
    throw new Error(`Example env file not found: ${examplePath}`)
  }

  const exampleContent = readFileSync(examplePath, "utf8")
  const targetContent = existsSync(targetPath)
    ? readFileSync(targetPath, "utf8")
    : ""

  const before = parseDotenv(targetContent)
  const mergedContent = mergeDotenvContent(targetContent, exampleContent, {
    onlyMissing: true,
    skipKeys: options?.skipKeys ?? DEFAULT_CLI_SKIP_KEYS,
    ...options,
  })
  const after = parseDotenv(mergedContent)

  const keysAdded = [...after.keys()].filter((key) => !before.has(key))
  const changed = mergedContent !== targetContent

  if (changed) {
    writeFileSync(targetPath, mergedContent)
  }

  return { changed, keysAdded }
}

export function readDotenvFile(path: string): Map<string, string> | null {
  if (!existsSync(path)) return null
  return parseDotenv(readFileSync(path, "utf8"))
}

export const DEFAULT_CLI_SKIP_KEYS = new Set<string>(CLI_MANAGED_KEYS)
