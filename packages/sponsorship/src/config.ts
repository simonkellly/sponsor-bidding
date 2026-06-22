import type { IncrementBracket } from "./domain/bidding"

export interface SponsorshipBrandConfig {
  organisationName: string
  portalName: string
  supportEmail: string
  logoUrl?: string
}

export interface SponsorshipMoneyConfig {
  currency: string
  minimumBidCents: number
  proxyIncrementBrackets: readonly IncrementBracket[]
}

export interface SponsorshipLocaleConfig {
  locale: string
  timeZone: string
}

export interface SponsorshipUrlConfig {
  portal: string
  admin: string
}

export interface SponsorshipConfig {
  brand: SponsorshipBrandConfig
  money: SponsorshipMoneyConfig
  locale: SponsorshipLocaleConfig
  urls: SponsorshipUrlConfig
}

function requireNonEmpty(label: string, value: string): void {
  if (value.trim().length === 0) {
    throw new Error(`${label} must not be empty.`)
  }
}

export function validateIncrementBrackets(
  brackets: readonly IncrementBracket[]
): void {
  if (brackets.length === 0) {
    throw new Error("At least one proxy increment bracket is required.")
  }

  let expectedMinimum = brackets[0].minCents
  for (const [index, bracket] of brackets.entries()) {
    if (
      !Number.isSafeInteger(bracket.minCents) ||
      !Number.isSafeInteger(bracket.incrementCents) ||
      bracket.minCents < 0 ||
      bracket.incrementCents <= 0
    ) {
      throw new Error(
        `Proxy increment bracket ${String(index + 1)} is invalid.`
      )
    }
    if (bracket.minCents !== expectedMinimum) {
      throw new Error("Proxy increment brackets must be contiguous.")
    }
    if (bracket.maxCents === null) {
      if (index !== brackets.length - 1) {
        throw new Error(
          "Only the final proxy increment bracket may be open-ended."
        )
      }
      continue
    }
    if (
      !Number.isSafeInteger(bracket.maxCents) ||
      bracket.maxCents < bracket.minCents
    ) {
      throw new Error(
        `Proxy increment bracket ${String(index + 1)} is invalid.`
      )
    }
    expectedMinimum = bracket.maxCents + 1
  }

  if (brackets.at(-1)?.maxCents !== null) {
    throw new Error("The final proxy increment bracket must be open-ended.")
  }
}

export function defineSponsorshipConfig(
  config: SponsorshipConfig
): SponsorshipConfig {
  requireNonEmpty("Organisation name", config.brand.organisationName)
  requireNonEmpty("Portal name", config.brand.portalName)
  requireNonEmpty("Support email", config.brand.supportEmail)
  requireNonEmpty("Currency", config.money.currency)
  requireNonEmpty("Locale", config.locale.locale)
  requireNonEmpty("Time zone", config.locale.timeZone)
  requireNonEmpty("Portal URL", config.urls.portal)
  requireNonEmpty("Admin URL", config.urls.admin)
  if (
    !Number.isSafeInteger(config.money.minimumBidCents) ||
    config.money.minimumBidCents <= 0
  ) {
    throw new Error("Minimum bid must be a positive whole number of cents.")
  }
  validateIncrementBrackets(config.money.proxyIncrementBrackets)
  return config
}
