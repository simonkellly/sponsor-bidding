import type { GenericActionCtx, GenericDataModel } from "convex/server"
import type { ComponentApi } from "../component/_generated/component"
import {
  renderSponsorshipEmail,
  type SponsorshipEmailBrand,
  type SponsorshipEmailDispatch,
} from "../email"

interface OutgoingEmail {
  to: string[]
  cc?: string[]
  subject: string
  text: string
  html: string
}

export interface DispatchSponsorshipEmailsOptions {
  /** Host branding rendered into every email. */
  brand: SponsorshipEmailBrand
  /** Resolve the portal link for a dispatch (login vs. auction vs. none). */
  resolvePortalUrl: (dispatch: SponsorshipEmailDispatch) => string | undefined
  /** Resolve the host's framework guide URL. */
  resolveGuideUrl: () => string | undefined
  /** Resolve the host admin page used by finance closure notices. */
  resolveAdminUrl: () => string | undefined
  /** Resolve host-owned finance recipients for internal closure notices. */
  resolveFinanceRecipients: () => Promise<string[]>
  /** Host email transport; returns the provider message id when available. */
  sendEmail: (email: OutgoingEmail) => Promise<{ emailId?: string }>
}

/**
 * Drain the shared sponsorship email outbox. The claim/render/complete/fail
 * orchestration lives here so both hosts behave identically; each host only
 * supplies branding, portal-url resolution, and an email transport.
 */
export async function dispatchSponsorshipEmails<DM extends GenericDataModel>(
  ctx: GenericActionCtx<DM>,
  component: ComponentApi,
  options: DispatchSponsorshipEmailsOptions
): Promise<void> {
  const dispatches = await ctx.runMutation(component.emailOutbox.claim, {
    now: Date.now(),
    limit: 20,
  })
  for (const dispatch of dispatches) {
    try {
      const portalUrl = options.resolvePortalUrl(dispatch)
      const rendered = renderSponsorshipEmail(
        {
          ...dispatch,
          context: {
            ...dispatch.context,
            portalUrl,
            frameworkGuideUrl: options.resolveGuideUrl(),
            adminUrl: options.resolveAdminUrl(),
          },
        },
        options.brand
      )
      const recipients =
        dispatch.audience === "finance"
          ? await options.resolveFinanceRecipients()
          : dispatch.recipientEmail === undefined
            ? []
            : [dispatch.recipientEmail]
      if (recipients.length === 0) {
        throw new Error(`No recipients configured for ${dispatch.audience}.`)
      }
      const { emailId } = await options.sendEmail({
        to: recipients,
        cc: dispatch.cc,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
      })
      await ctx.runMutation(component.emailOutbox.complete, {
        dispatchId: dispatch.id,
        processingToken: dispatch.processingToken,
        emailId,
      })
    } catch (error) {
      await ctx.runMutation(component.emailOutbox.fail, {
        dispatchId: dispatch.id,
        processingToken: dispatch.processingToken,
        message: error instanceof Error ? error.message : "Email failed.",
      })
    }
  }
}
