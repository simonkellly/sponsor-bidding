import { createSponsorPortalApi } from "@si/sponsorship/server/portal"
import { components } from "../_generated/api"
import { mutation, query } from "../_generated/server"

export const {
  listAuctions,
  getAuction,
  placeBid,
  setMaxBid,
  listMySponsorships,
} = createSponsorPortalApi({
  query,
  mutation,
  sponsorship: components.sponsorship,
  sponsorAuth: components.sponsorAuth,
})
