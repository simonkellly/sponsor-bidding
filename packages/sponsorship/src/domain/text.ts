export const MAX_TEXT_LENGTH = 10_000

export function sanitizeText(input: string | undefined | null): string {
  if (input === undefined || input === null) {
    return ""
  }

  return input.trim().replace(/[<>]/g, "").slice(0, MAX_TEXT_LENGTH)
}

export function normalizeOptionalText(
  value: string | undefined | null
): string | undefined {
  const sanitized = sanitizeText(value)
  return sanitized.length === 0 ? undefined : sanitized
}
