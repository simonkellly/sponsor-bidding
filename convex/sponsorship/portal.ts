import { createSponsorPortalApi } from "@si/sponsorship/server/portal"
import { components } from "@/convex/_generated/api"
import { mutation, query } from "@/convex/_generated/server"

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
