import type { SponsorshipCompetitionSummary } from "./api/portal"
import { z } from "zod"

export interface WcaCompetitionOption {
  id: string
  name: string
  city: string
  countryIso2: string
  startDate: string
  endDate: string
}

const optionSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  country_iso2: z.string(),
  start_date: z.string(),
  end_date: z.string(),
})

const competitionSchema = z.object({
  name: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  venue_address: z.string().optional(),
  venue: z
    .union([z.string(), z.object({ address: z.string().optional() })])
    .optional(),
  city: z.string().optional(),
  country_iso2: z.string().optional(),
  competitor_limit: z.number().optional(),
  event_ids: z.array(z.string()).optional(),
  latitude_degrees: z.number().optional(),
  longitude_degrees: z.number().optional(),
})

function baseUrl(value: string) {
  return value.replace(/\/$/, "")
}

function joinAddress(parts: (string | undefined)[]): string {
  return parts
    .map((value) => value?.trim() ?? "")
    .filter((value) => value.length > 0)
    .join(", ")
}

function resolveCompetitionAddress(
  record: z.infer<typeof competitionSchema>
): string {
  const venueAddress = record.venue_address?.trim() ?? ""
  if (venueAddress.length > 0) return venueAddress
  const venueName =
    typeof record.venue === "string" ? record.venue : record.venue?.address
  return joinAddress([venueName, record.city, record.country_iso2])
}

function mapOption(input: z.infer<typeof optionSchema>): WcaCompetitionOption {
  return {
    id: input.id,
    name: input.name,
    city: input.city,
    countryIso2: input.country_iso2,
    startDate: input.start_date,
    endDate: input.end_date,
  }
}

export async function fetchWcaCompetitionSummary(input: {
  baseUrl: string
  competitionId: string
}): Promise<SponsorshipCompetitionSummary> {
  const response = await fetch(
    `${baseUrl(input.baseUrl)}/api/v0/competitions/${encodeURIComponent(input.competitionId)}`
  )
  if (!response.ok) {
    throw new Error(`WCA lookup failed (${String(response.status)}).`)
  }
  const result = competitionSchema.safeParse(await response.json())
  if (!result.success) {
    throw new Error("WCA returned an invalid competition record.")
  }
  const record = result.data
  return {
    name: record.name,
    address: resolveCompetitionAddress(record),
    startDate: record.start_date,
    endDate: record.end_date,
    competitorLimit: record.competitor_limit,
    eventIds: record.event_ids ?? [],
    latitude: record.latitude_degrees,
    longitude: record.longitude_degrees,
  }
}

export function buildWcaAuthorizeUrl(input: {
  baseUrl: string
  clientId: string
  redirectUri: string
  scope: string
  state: string
}): string {
  const url = new URL(`${baseUrl(input.baseUrl)}/oauth/authorize`)
  url.searchParams.set("client_id", input.clientId)
  url.searchParams.set("redirect_uri", input.redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", input.scope)
  if (input.state.length > 0) {
    url.searchParams.set("state", input.state)
  }
  return url.toString()
}

export interface WcaUserProfile {
  wcaUserId: number
  name?: string
  email?: string
  avatarUrl?: string
}

const wcaMeSchema = z.object({
  me: z.object({
    id: z.number(),
    name: z.string().optional(),
    email: z.string().optional(),
    avatar: z.object({ url: z.string().optional() }).optional(),
  }),
})

/**
 * Exchange a WCA OAuth authorization code for the authenticated user's profile.
 * Returns `null` on any failure so hosts can treat it as "login not available".
 */
export async function exchangeWcaCodeForProfile(input: {
  baseUrl: string
  clientId: string
  clientSecret: string
  redirectUri: string
  code: string
}): Promise<WcaUserProfile | null> {
  const base = baseUrl(input.baseUrl)
  const tokenResponse = await fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
    }),
  })
  if (!tokenResponse.ok) return null
  const tokenBody = z
    .object({ access_token: z.string() })
    .safeParse(await tokenResponse.json())
  if (!tokenBody.success) return null
  const meResponse = await fetch(`${base}/api/v0/me`, {
    headers: { Authorization: `Bearer ${tokenBody.data.access_token}` },
  })
  if (!meResponse.ok) return null
  const body = wcaMeSchema.safeParse(await meResponse.json())
  if (!body.success) return null
  return {
    wcaUserId: body.data.me.id,
    name: body.data.me.name,
    email: body.data.me.email,
    avatarUrl: body.data.me.avatar?.url,
  }
}

export async function listMyWcaCompetitions(input: {
  baseUrl: string
  accessToken: string
}): Promise<WcaCompetitionOption[]> {
  const response = await fetch(
    `${baseUrl(input.baseUrl)}/api/v0/competitions/mine`,
    {
      headers: { Authorization: `Bearer ${input.accessToken}` },
    }
  )
  if (!response.ok) throw new Error("WCA My competitions lookup failed.")
  const result = z
    .object({
      future_competitions: z.array(optionSchema),
      past_competitions: z.array(optionSchema),
      bookmarked_competitions: z.array(optionSchema),
    })
    .safeParse(await response.json())
  if (!result.success) throw new Error("WCA returned invalid competitions.")
  const byId = new Map(
    [
      ...result.data.future_competitions,
      ...result.data.past_competitions,
      ...result.data.bookmarked_competitions,
    ].map((competition) => [competition.id, competition])
  )
  return [...byId.values()].map(mapOption)
}

export async function searchWcaCompetitions(input: {
  baseUrl: string
  query: string
}): Promise<WcaCompetitionOption[]> {
  const query = input.query.trim()
  if (query.length === 0) return []
  const url = new URL(`${baseUrl(input.baseUrl)}/api/v0/competitions`)
  url.searchParams.set("q", query)
  url.searchParams.set("sort", "-start_date")
  const response = await fetch(url)
  if (!response.ok) throw new Error("WCA competition search failed.")
  const result = z.array(optionSchema).safeParse(await response.json())
  if (!result.success) throw new Error("WCA returned invalid competitions.")
  return result.data.slice(0, 20).map(mapOption)
}
