import { createSponsorAuthApi } from "@si/sponsorship/server/portal"
import { components } from "../_generated/api"
import { mutation, query } from "../_generated/server"

export const { me, updateDisplayName } = createSponsorAuthApi({
  query,
  mutation,
  sponsorship: components.sponsorship,
  sponsorAuth: components.sponsorAuth,
})
