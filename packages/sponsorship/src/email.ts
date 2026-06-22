export type SponsorshipEmailType =
  | "invite"
  | "auction_scheduled"
  | "auction_started"
  | "auction_active_reminder"
  | "auction_ebay_outbid"
  | "auction_closed_winner"
  | "auction_closed_outbid"
  | "auction_closed_none"
  | "internal_invoice"

export interface SponsorshipEmailBrand {
  organisationName: string
  supportEmail: string
}

export interface SponsorshipEmailDispatch {
  id: string
  auctionId?: string
  emailType: SponsorshipEmailType
  audience: "sponsor" | "finance"
  recipientEmail?: string
  recipientName?: string
  cc?: string[]
  subject: string
  message: string
  attempts: number
  context?: {
    competitionName?: string
    portalUrl?: string
    adminUrl?: string
    settlementAmountCents?: number
    winnerSponsorName?: string
    currency?: string
    startsAt?: number
    endsAt?: number
    framework?: "first_sealed" | "vickrey" | "ebay_proxy"
    frameworkGuideUrl?: string
    startPriceCents?: number
    sponsorHasBid?: boolean
    antiSnipingEnabled?: boolean
  }
}

/** A single label/value row in an email's info stack (value may be a link). */
export interface EmailInfoRow {
  label: string
  value: string
  valueHref?: string
}

/**
 * The structured content of one sponsorship email, independent of how it is
 * rendered. Restoring this layered model (rather than a single body string) is
 * what gives each lifecycle/outcome email its distinct title, personalised
 * subtitle, info stack, call to action, and footnotes.
 */
export interface EmailTemplateCopy {
  preview: string
  title: string
  subtitle: string
  ctaLabel: string
  ctaHref?: string
  infoRows: EmailInfoRow[]
  bodyParagraphs: string[]
  footnoteParagraphs: string[]
  showAntiSnipingNote: boolean
}

const ANTI_SNIPING_FOOTNOTE =
  "Note: anti-sniping rules may extend the closing time if a bid is placed in the final minutes."

const PORTAL_REVISIT_FOOTNOTE =
  "You can revisit this auction at any time in the sponsor portal."

const SCHEDULED_PORTAL_FOOTNOTE =
  "You will receive another email when bidding opens. You can also check the sponsor portal at any time."

export const INVITE_GETTING_STARTED_STEPS = [
  "1) Open the sponsor portal using the button below.",
  "2) Sign in using the one-time email code we send you.",
] as const

const INVITE_PORTAL_URL_HINT = "You can reuse this link for future bids."

export const INTERNAL_INVOICE_NEXT_STEPS = [
  "1) Confirm sponsorship status on the competition record.",
  "2) Send invoice and payment instructions.",
  "3) Record follow-up actions in HQ.",
] as const

type EmailContext = NonNullable<SponsorshipEmailDispatch["context"]> & {
  recipientName?: string
}

function money(cents: number, currency = "EUR") {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(
    cents / 100
  )
}

export function formatEmailDateTime(timestamp: number) {
  return `${new Intl.DateTimeFormat("en-IE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Dublin",
  }).format(timestamp)} (Ireland time)`
}

function competitionName(ctx: EmailContext): string {
  return ctx.competitionName ?? "the competition"
}

function frameworkLabel(ctx: EmailContext): string | undefined {
  switch (ctx.framework) {
    case "first_sealed":
      return "First-price sealed bid"
    case "vickrey":
      return "Vickrey sealed bid"
    case "ebay_proxy":
      return "Proxy bidding"
    case undefined:
      return undefined
  }
}

function recipientSubtitle(
  ctx: EmailContext,
  withName: (recipient: string) => string,
  withoutName: string
): string {
  return ctx.recipientName !== undefined && ctx.recipientName.length > 0
    ? withName(ctx.recipientName)
    : withoutName
}

function scheduleInfoRows(ctx: EmailContext): EmailInfoRow[] {
  const rows: EmailInfoRow[] = []
  if (ctx.startsAt !== undefined) {
    rows.push({
      label: "Bidding opens",
      value: formatEmailDateTime(ctx.startsAt),
    })
  }
  if (ctx.endsAt !== undefined) {
    rows.push({
      label: "Bidding closes",
      value: formatEmailDateTime(ctx.endsAt),
    })
  }
  return rows
}

function frameworkInfoRow(ctx: EmailContext): EmailInfoRow[] {
  const label = frameworkLabel(ctx)
  if (label === undefined) return []
  return [
    {
      label: "Auction format",
      value: label,
      ...(ctx.frameworkGuideUrl !== undefined &&
      ctx.frameworkGuideUrl.length > 0
        ? { valueHref: ctx.frameworkGuideUrl }
        : {}),
    },
  ]
}

function scheduledCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const currency = ctx.currency ?? "EUR"
  const infoRows: EmailInfoRow[] = [
    { label: "Competition", value: name },
    ...scheduleInfoRows(ctx),
    ...frameworkInfoRow(ctx),
  ]
  if (ctx.startPriceCents !== undefined) {
    infoRows.push({
      label: "Starting price",
      value: money(ctx.startPriceCents, currency),
    })
  }
  return {
    preview: `${name}: bidding opening soon`,
    title: `${name}: bidding opening soon`,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) =>
        ctx.startsAt !== undefined
          ? `Hi ${recipient}, bidding for ${name} sponsorship will open on ${formatEmailDateTime(ctx.startsAt)}.`
          : `Hi ${recipient}, bidding for ${name} sponsorship will open soon.`,
      ctx.startsAt !== undefined
        ? `Bidding for ${name} sponsorship will open on ${formatEmailDateTime(ctx.startsAt)}.`
        : `Bidding for ${name} sponsorship will open soon.`
    ),
    ctaLabel: "View in portal",
    infoRows,
    bodyParagraphs: [],
    footnoteParagraphs: [SCHEDULED_PORTAL_FOOTNOTE],
    showAntiSnipingNote: false,
  }
}

function startedCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const body =
    ctx.endsAt !== undefined
      ? `Bidding is now live. Submit your bid before ${formatEmailDateTime(ctx.endsAt)}.`
      : "Bidding is now live in the sponsor portal."
  return {
    preview: "Sponsorship bidding has started",
    title: `${name} sponsorship is open`,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) => `Hi ${recipient}, ${body}`,
      body
    ),
    ctaLabel: "Open auction",
    infoRows: [
      { label: "Competition", value: name },
      { label: "Status", value: "Bidding open" },
      ...scheduleInfoRows(ctx),
      ...frameworkInfoRow(ctx),
    ],
    bodyParagraphs: [],
    footnoteParagraphs: [PORTAL_REVISIT_FOOTNOTE],
    showAntiSnipingNote: false,
  }
}

function activeReminderCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const headerText = `${name}: bidding closes in 1 hour`
  return {
    preview: headerText,
    title: headerText,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) =>
        `Hi ${recipient}, bidding for ${name} sponsorship closes in approximately 1 hour.`,
      `Bidding for ${name} sponsorship closes in approximately 1 hour.`
    ),
    ctaLabel: "View in portal",
    infoRows: [
      { label: "Competition", value: name },
      ...(ctx.endsAt !== undefined
        ? [{ label: "Bidding closes", value: formatEmailDateTime(ctx.endsAt) }]
        : []),
      ...frameworkInfoRow(ctx),
    ],
    bodyParagraphs: [
      ctx.sponsorHasBid === true
        ? "You have a bid in place."
        : "You have not yet placed a bid.",
    ],
    footnoteParagraphs: [],
    showAntiSnipingNote: true,
  }
}

function outbidCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const headerText = `${name}: you have been outbid`
  return {
    preview: headerText,
    title: headerText,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) =>
        `Hi ${recipient}, you have been outbid in the sponsorship auction for ${name}.`,
      `You have been outbid in the sponsorship auction for ${name}.`
    ),
    ctaLabel: "Place a new bid",
    infoRows: [
      { label: "Competition", value: name },
      ...(ctx.endsAt !== undefined
        ? [{ label: "Bidding closes", value: formatEmailDateTime(ctx.endsAt) }]
        : []),
    ],
    bodyParagraphs: [],
    footnoteParagraphs: [],
    showAntiSnipingNote: true,
  }
}

function closedWinnerCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const currency = ctx.currency ?? "EUR"
  const body =
    ctx.settlementAmountCents !== undefined
      ? `Congratulations. Your winning bid is ${money(ctx.settlementAmountCents, currency)}. The Sponsorship Team will follow up with invoice details.`
      : "Congratulations. You are the confirmed sponsor. The Sponsorship Team will follow up with invoice details."
  const infoRows: EmailInfoRow[] = [
    { label: "Competition", value: name },
    { label: "Status", value: "Winner confirmed" },
  ]
  if (ctx.settlementAmountCents !== undefined) {
    infoRows.push({
      label: "Winning bid",
      value: money(ctx.settlementAmountCents, currency),
    })
  }
  infoRows.push(...scheduleInfoRows(ctx))
  return {
    preview: "You are the winning sponsor",
    title: `You won ${name}`,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) => `Hi ${recipient}, ${body}`,
      body
    ),
    ctaLabel: "View result",
    infoRows,
    bodyParagraphs: [],
    footnoteParagraphs: [PORTAL_REVISIT_FOOTNOTE],
    showAntiSnipingNote: false,
  }
}

function closedOutbidCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const body =
    "This sponsorship auction has now closed. Thank you for participating."
  return {
    preview: "Auction has closed",
    title: `${name} bidding closed`,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) => `Hi ${recipient}, ${body}`,
      body
    ),
    ctaLabel: "View outcome",
    infoRows: [
      { label: "Competition", value: name },
      { label: "Status", value: "Auction closed" },
      ...scheduleInfoRows(ctx),
    ],
    bodyParagraphs: [],
    footnoteParagraphs: [PORTAL_REVISIT_FOOTNOTE],
    showAntiSnipingNote: false,
  }
}

function closedNoneCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const body = "This sponsorship auction closed without a winning bid."
  return {
    preview: "Auction closed without a winner",
    title: `${name} closed with no winner`,
    subtitle: recipientSubtitle(
      ctx,
      (recipient) => `Hi ${recipient}, ${body}`,
      body
    ),
    ctaLabel: "View auction",
    infoRows: [
      { label: "Competition", value: name },
      { label: "Status", value: "No winner" },
      ...scheduleInfoRows(ctx),
    ],
    bodyParagraphs: [],
    footnoteParagraphs: [PORTAL_REVISIT_FOOTNOTE],
    showAntiSnipingNote: false,
  }
}

function inviteCopy(ctx: EmailContext): EmailTemplateCopy {
  const sponsorName = ctx.recipientName ?? "Sponsor"
  return {
    preview: "Sponsor portal access details",
    title: "Sponsor portal access",
    subtitle: `Hi ${sponsorName}, your sponsor portal account is ready.`,
    ctaLabel: "Open sponsor portal",
    infoRows: [],
    bodyParagraphs: [...INVITE_GETTING_STARTED_STEPS, INVITE_PORTAL_URL_HINT],
    footnoteParagraphs: [],
    showAntiSnipingNote: false,
  }
}

function internalInvoiceCopy(ctx: EmailContext): EmailTemplateCopy {
  const name = competitionName(ctx)
  const currency = ctx.currency ?? "EUR"
  const hasWinner = ctx.winnerSponsorName !== undefined
  const infoRows: EmailInfoRow[] = [
    { label: "Competition", value: name },
    {
      label: hasWinner ? "Winner confirmed" : "No winner",
      value: hasWinner
        ? (ctx.winnerSponsorName ?? "Unknown sponsor")
        : "No winning sponsor",
    },
  ]
  if (ctx.settlementAmountCents !== undefined) {
    infoRows.push({
      label: "Winning bid",
      value: money(ctx.settlementAmountCents, currency),
    })
  }
  return {
    preview: `${name} sponsorship outcome`,
    title: "Invoice follow-up required",
    subtitle:
      "Please review the sponsorship outcome and arrange invoicing in HQ.",
    ctaLabel: "Open sponsorship admin",
    infoRows,
    bodyParagraphs: [...INTERNAL_INVOICE_NEXT_STEPS],
    footnoteParagraphs: [],
    showAntiSnipingNote: false,
  }
}

/** The structured copy for a sponsorship email of the given type. */
export function sponsorshipEmailTemplateCopy(
  type: SponsorshipEmailType,
  ctx: EmailContext
): EmailTemplateCopy {
  switch (type) {
    case "invite":
      return inviteCopy(ctx)
    case "auction_scheduled":
      return scheduledCopy(ctx)
    case "auction_started":
      return startedCopy(ctx)
    case "auction_active_reminder":
      return activeReminderCopy(ctx)
    case "auction_ebay_outbid":
      return outbidCopy(ctx)
    case "auction_closed_winner":
      return closedWinnerCopy(ctx)
    case "auction_closed_outbid":
      return closedOutbidCopy(ctx)
    case "auction_closed_none":
      return closedNoneCopy(ctx)
    case "internal_invoice":
      return internalInvoiceCopy(ctx)
  }
}

function emailSubject(type: SponsorshipEmailType, ctx: EmailContext): string {
  const name = competitionName(ctx)
  switch (type) {
    case "invite":
      return "Sponsor portal access"
    case "auction_scheduled":
      return `${name}: bidding opening soon`
    case "auction_started":
      return `${name}: sponsorship bidding is live`
    case "auction_active_reminder":
      return `${name}: bidding closes in 1 hour`
    case "auction_ebay_outbid":
      return `${name}: you have been outbid`
    case "auction_closed_winner":
      return `${name}: you are the confirmed sponsor`
    case "auction_closed_outbid":
    case "auction_closed_none":
      return `${name}: sponsorship auction closed`
    case "internal_invoice":
      return `${name}: sponsorship invoice follow-up required`
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function renderText(
  copy: EmailTemplateCopy,
  brand: SponsorshipEmailBrand
): string {
  const blocks: string[] = [copy.title, copy.subtitle]
  if (copy.infoRows.length > 0) {
    blocks.push(
      copy.infoRows
        .map((row) =>
          row.valueHref !== undefined
            ? `${row.label}: ${row.value} (${row.valueHref})`
            : `${row.label}: ${row.value}`
        )
        .join("\n")
    )
  }
  for (const paragraph of copy.bodyParagraphs) blocks.push(paragraph)
  if (copy.ctaHref !== undefined && copy.ctaHref.length > 0) {
    blocks.push(`${copy.ctaLabel}: ${copy.ctaHref}`)
  }
  for (const footnote of copy.footnoteParagraphs) blocks.push(footnote)
  if (copy.showAntiSnipingNote) blocks.push(ANTI_SNIPING_FOOTNOTE)
  blocks.push(`Questions? Contact ${brand.supportEmail}.`)
  blocks.push(brand.organisationName)
  return blocks.join("\n\n")
}

function renderHtml(
  copy: EmailTemplateCopy,
  brand: SponsorshipEmailBrand
): string {
  const parts: string[] = [
    `<h1>${escapeHtml(copy.title)}</h1>`,
    `<p>${escapeHtml(copy.subtitle)}</p>`,
  ]
  if (copy.infoRows.length > 0) {
    parts.push(
      `<table>${copy.infoRows
        .map((row) => {
          const value =
            row.valueHref !== undefined
              ? `<a href="${escapeHtml(row.valueHref)}">${escapeHtml(row.value)}</a>`
              : escapeHtml(row.value)
          return `<tr><th align="left">${escapeHtml(row.label)}</th><td>${value}</td></tr>`
        })
        .join("")}</table>`
    )
  }
  for (const paragraph of copy.bodyParagraphs) {
    parts.push(`<p>${escapeHtml(paragraph)}</p>`)
  }
  if (copy.ctaHref !== undefined && copy.ctaHref.length > 0) {
    parts.push(
      `<p><a class="cta" href="${escapeHtml(copy.ctaHref)}">${escapeHtml(copy.ctaLabel)}</a></p>`
    )
  }
  for (const footnote of copy.footnoteParagraphs) {
    parts.push(`<p class="footnote">${escapeHtml(footnote)}</p>`)
  }
  if (copy.showAntiSnipingNote) {
    parts.push(`<p class="footnote">${escapeHtml(ANTI_SNIPING_FOOTNOTE)}</p>`)
  }
  parts.push(
    `<p class="footnote">Questions? Contact ${escapeHtml(brand.supportEmail)}.</p>`,
    `<p class="signature">${escapeHtml(brand.organisationName)}</p>`
  )
  return `<div>${parts.join("")}</div>`
}

export function renderSponsorshipEmail(
  dispatch: SponsorshipEmailDispatch,
  brand: SponsorshipEmailBrand
) {
  const ctx: EmailContext = {
    ...dispatch.context,
    recipientName: dispatch.recipientName,
  }
  const copy = sponsorshipEmailTemplateCopy(dispatch.emailType, ctx)
  // Finance closure notices link to admin; sponsor-facing emails link to portal.
  const ctaHref =
    dispatch.emailType === "internal_invoice" ? ctx.adminUrl : ctx.portalUrl
  const resolved: EmailTemplateCopy = { ...copy, ctaHref }
  return {
    subject: emailSubject(dispatch.emailType, ctx),
    text: renderText(resolved, brand),
    html: renderHtml(resolved, brand),
  }
}
