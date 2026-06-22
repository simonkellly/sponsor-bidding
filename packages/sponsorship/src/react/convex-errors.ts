import { ConvexError } from "convex/values"

export function messageFromErrorPayload(
  // oxlint-disable-next-line typescript/no-restricted-types -- validates arbitrary error payloads at the boundary
  value: unknown
): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message
  }
  return null
}

export function toSponsorBidErrorMessage(
  // oxlint-disable-next-line typescript/no-restricted-types -- catch bindings are unknown
  caught: unknown,
  fallback = "Failed to submit bid."
): string {
  if (caught instanceof ConvexError) {
    return messageFromErrorPayload(caught.data) ?? fallback
  }
  return fallback
}
