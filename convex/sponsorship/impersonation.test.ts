import { convexTest } from "convex-test"
import { describe, expect, test } from "vitest"
import { api } from "@/convex/_generated/api"
import schema from "@/convex/schema"
import { modules } from "@/convex/test.setup"
import { seedDirectorUser } from "@/convex/testHelpers"
import sponsorshipSchema from "../../packages/sponsorship/src/component/schema"
import sponsorAuthSchema from "./auth/component/sponsorAuth/schema"

const sponsorshipModules = import.meta.glob(
  "../../packages/sponsorship/src/component/**/*.ts"
)
const sponsorAuthModules = import.meta.glob(
  "./auth/component/sponsorAuth/**/*.ts"
)

function createTestBackend() {
  const t = convexTest(schema, modules)
  t.registerComponent("sponsorship", sponsorshipSchema, sponsorshipModules)
  t.registerComponent("sponsorAuth", sponsorAuthSchema, sponsorAuthModules)
  return t
}

function tokenFromUrl(url: string): string {
  const token = new URL(url).searchParams.get("token")
  if (token === null) throw new Error("Expected impersonation token in URL")
  return token
}

async function createSponsor(
  t: ReturnType<typeof createTestBackend>,
  suffix: string
) {
  const directorId = await t.run((ctx) => seedDirectorUser(ctx))
  const director = t.withIdentity({ subject: directorId })
  const sponsorId = await director.mutation(
    api.sponsorship.admin.createSponsor,
    {
      name: `Sponsor ${suffix}`,
      email: `${suffix.toLowerCase()}@example.com`,
    }
  )
  await director.mutation(api.sponsorship.admin.sendAccessEmail, { sponsorId })
  return { director, sponsorId }
}

describe("sponsor impersonation", () => {
  test("directors can redeem sponsor links into portal sessions", async () => {
    const t = createTestBackend()
    const { director, sponsorId } = await createSponsor(t, "Owner")

    const link = await director.mutation(
      api.sponsorship.impersonation.createLink,
      { sponsorId, reason: "Support request" }
    )
    const redeemed = await t.mutation(
      api.sponsorship.impersonation.redeemToken,
      { token: tokenFromUrl(link.url) }
    )
    const profile = await t.query(api.sponsorship.auth.me, {
      sessionToken: redeemed.sessionToken,
    })

    expect(redeemed.sessionExpiresAt).toBe(link.sessionExpiresAt)
    expect(profile?.sponsor.id).toBe(sponsorId)
    expect(profile?.permissions.canBid).toBe(true)
  })

  test("directors can impersonate a specific sponsor contact", async () => {
    const t = createTestBackend()
    const { director, sponsorId } = await createSponsor(t, "ContactOwner")
    const contactId = await director.mutation(
      api.sponsorship.admin.createContact,
      {
        sponsorId,
        name: "Finance Contact",
        email: "finance-contact@example.com",
        receivesCc: true,
        portalAccess: true,
        canBid: false,
      }
    )

    const link = await director.mutation(
      api.sponsorship.impersonation.createLink,
      { sponsorId, contactId, reason: "Support request" }
    )
    const redeemed = await t.mutation(
      api.sponsorship.impersonation.redeemToken,
      { token: tokenFromUrl(link.url) }
    )
    const profile = await t.query(api.sponsorship.auth.me, {
      sessionToken: redeemed.sessionToken,
    })

    expect(redeemed.sponsorName).toBe("Finance Contact")
    expect(profile?.contact?.email).toBe("finance-contact@example.com")
    expect(profile?.permissions.canBid).toBe(false)
  })

  test("inactive sponsors cannot be impersonated", async () => {
    const t = createTestBackend()
    const { director, sponsorId } = await createSponsor(t, "Inactive")
    await director.mutation(api.sponsorship.admin.updateSponsor, {
      sponsorId,
      active: false,
    })

    await expect(
      director.mutation(api.sponsorship.impersonation.createLink, {
        sponsorId,
        reason: "Support request",
      })
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } })
  })
})
