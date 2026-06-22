const convexUrl: string | undefined = import.meta.env.VITE_CONVEX_URL
if (typeof convexUrl !== "string" || convexUrl.length === 0)
  throw new Error("Missing VITE_CONVEX_URL.")
export const config = {
  convexUrl,
  organisationName:
    import.meta.env.VITE_ORGANISATION_NAME?.trim() ?? "Sponsorship Admin",
  currency: import.meta.env.VITE_SPONSOR_CURRENCY?.trim() ?? "EUR",
  incrementBrackets: (() => {
    const raw = import.meta.env.VITE_SPONSOR_INCREMENT_BRACKETS?.trim()
    if (raw === undefined || raw.length === 0) {
      return EBAY_DE_EUR_INCREMENT_BRACKETS
    }
    const parsed = z
      .array(
        z.object({
          minCents: z.number().int().nonnegative(),
          maxCents: z.number().int().nonnegative().nullable(),
          incrementCents: z.number().int().positive(),
        })
      )
      .safeParse(JSON.parse(raw))
    if (!parsed.success) {
      throw new Error("VITE_SPONSOR_INCREMENT_BRACKETS is invalid.")
    }
    return parsed.data
  })(),
}
import { EBAY_DE_EUR_INCREMENT_BRACKETS } from "@si/sponsorship/domain/bidding"
import { z } from "zod"
