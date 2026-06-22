import { SponsorImpersonationBanner } from "@si/sponsorship/react/sponsor-impersonation-banner"
import { SponsorPageShell } from "@si/sponsorship/react/sponsor-page-layout"
import type { ComponentProps } from "react"
import { useSponsorSession } from "./auth"
import { usePortalSignOut } from "./use-portal-sign-out"

export { SponsorPageHeader } from "@si/sponsorship/react/sponsor-page-layout"

export function PortalPageShell(
  props: ComponentProps<typeof SponsorPageShell>
) {
  const session = useSponsorSession()
  const signOut = usePortalSignOut()
  const banner =
    session.isImpersonating && session.sessionToken !== null ? (
      <SponsorImpersonationBanner
        sessionToken={session.sessionToken}
        onEnd={() => void signOut()}
      />
    ) : null

  return <SponsorPageShell {...props} banner={banner} />
}
