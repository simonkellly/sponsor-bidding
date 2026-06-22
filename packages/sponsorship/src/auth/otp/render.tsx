import { render } from "@react-email/components"
import OtpSignInEmail from "./otpSignIn"
import type { SponsorPortalOtpEmailProps } from "./types"

export function buildSponsorPortalOtpEmail(
  props: SponsorPortalOtpEmailProps
): Promise<{ html: string; plainText: string }> {
  const element = <OtpSignInEmail {...props} />
  return Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]).then(([html, plainText]) => ({ html, plainText }))
}
