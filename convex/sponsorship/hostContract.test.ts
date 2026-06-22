import { getFunctionName, type FunctionReference } from "convex/server"
import { describe, expect, test } from "vitest"
import { api as hqApi } from "../_generated/api"
import { api as standaloneApi } from "../../apps/standalone-sponsor/convex/_generated/api"
import { sponsorshipAdminApi } from "@si/sponsorship/api/admin"
import { sponsorPortalApi } from "@si/sponsorship/api/portal"

type PublicReference = FunctionReference<"query" | "mutation" | "action">

function names(references: readonly PublicReference[]): string[] {
  return references.map((reference) => getFunctionName(reference))
}

describe("sponsorship host contract", () => {
  test("HQ and standalone expose the shared admin facade", () => {
    const shared = Object.values(sponsorshipAdminApi)
    const hq = [
      hqApi.sponsorship.admin.listSponsors,
      hqApi.sponsorship.admin.createSponsor,
      hqApi.sponsorship.admin.updateSponsor,
      hqApi.sponsorship.admin.sendAccessEmail,
      hqApi.sponsorship.admin.revokeSessions,
      hqApi.sponsorship.admin.listContacts,
      hqApi.sponsorship.admin.createContact,
      hqApi.sponsorship.admin.updateContact,
      hqApi.sponsorship.admin.setPrimaryContact,
      hqApi.sponsorship.admin.sendContactAccessEmail,
      hqApi.sponsorship.admin.revokeContactSessions,
      hqApi.sponsorship.admin.listAuctions,
      hqApi.sponsorship.admin.getAuction,
      hqApi.sponsorship.admin.createAuction,
      hqApi.sponsorship.admin.updateAuction,
      hqApi.sponsorship.admin.publishAuction,
      hqApi.sponsorship.admin.removeAuction,
      hqApi.sponsorship.admin.closeAuction,
      hqApi.sponsorship.admin.getCompetitionSponsorshipStatus,
      hqApi.sponsorship.admin.getCompetitionSponsorshipStatuses,
      hqApi.sponsorship.admin.setCompetitionSponsorshipOverride,
    ] as const
    const standalone = [
      standaloneApi.sponsorship.admin.listSponsors,
      standaloneApi.sponsorship.admin.createSponsor,
      standaloneApi.sponsorship.admin.updateSponsor,
      standaloneApi.sponsorship.admin.sendAccessEmail,
      standaloneApi.sponsorship.admin.revokeSessions,
      standaloneApi.sponsorship.admin.listContacts,
      standaloneApi.sponsorship.admin.createContact,
      standaloneApi.sponsorship.admin.updateContact,
      standaloneApi.sponsorship.admin.setPrimaryContact,
      standaloneApi.sponsorship.admin.sendContactAccessEmail,
      standaloneApi.sponsorship.admin.revokeContactSessions,
      standaloneApi.sponsorship.admin.listAuctions,
      standaloneApi.sponsorship.admin.getAuction,
      standaloneApi.sponsorship.admin.createAuction,
      standaloneApi.sponsorship.admin.updateAuction,
      standaloneApi.sponsorship.admin.publishAuction,
      standaloneApi.sponsorship.admin.removeAuction,
      standaloneApi.sponsorship.admin.closeAuction,
      standaloneApi.sponsorship.admin.getCompetitionSponsorshipStatus,
      standaloneApi.sponsorship.admin.getCompetitionSponsorshipStatuses,
      standaloneApi.sponsorship.admin.setCompetitionSponsorshipOverride,
    ] as const
    expect(names(hq)).toEqual(names(shared))
    expect(names(standalone)).toEqual(names(shared))
  })

  test("HQ and standalone expose the shared sponsor portal facade", () => {
    const shared = [
      ...Object.values(sponsorPortalApi.portal),
      ...Object.values(sponsorPortalApi.auth),
    ]
    const hq = [
      hqApi.sponsorship.portal.listAuctions,
      hqApi.sponsorship.portal.getAuction,
      hqApi.sponsorship.portal.placeBid,
      hqApi.sponsorship.portal.setMaxBid,
      hqApi.sponsorship.portal.listMySponsorships,
      hqApi.sponsorship.auth.me,
      hqApi.sponsorship.auth.updateDisplayName,
    ] as const
    const standalone = [
      standaloneApi.sponsorship.portal.listAuctions,
      standaloneApi.sponsorship.portal.getAuction,
      standaloneApi.sponsorship.portal.placeBid,
      standaloneApi.sponsorship.portal.setMaxBid,
      standaloneApi.sponsorship.portal.listMySponsorships,
      standaloneApi.sponsorship.auth.me,
      standaloneApi.sponsorship.auth.updateDisplayName,
    ] as const
    expect(names(hq)).toEqual(names(shared))
    expect(names(standalone)).toEqual(names(shared))
  })

  test("HQ and standalone expose sponsor-authorized snapshot refresh", () => {
    expect(
      names([
        hqApi.sponsorship.competitions.refreshCompetitionSnapshot,
        standaloneApi.sponsorship.competitions.refreshCompetitionSnapshot,
      ])
    ).toEqual([
      "sponsorship/competitions:refreshCompetitionSnapshot",
      "sponsorship/competitions:refreshCompetitionSnapshot",
    ])
  })
})
