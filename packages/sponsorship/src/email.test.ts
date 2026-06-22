import { describe, expect, test } from "vitest"
import {
  formatEmailDateTime,
  renderSponsorshipEmail,
  type SponsorshipEmailDispatch,
  type SponsorshipEmailType,
} from "./email"

const BRAND = {
  organisationName: "Speedcubing Ireland",
  supportEmail: "support@example.com",
}

const STARTS_AT = Date.UTC(2027, 0, 2, 10, 30)
const ENDS_AT = Date.UTC(2027, 6, 2, 10, 30)

function render(
  emailType: SponsorshipEmailType,
  context: SponsorshipEmailDispatch["context"],
  overrides: Partial<SponsorshipEmailDispatch> = {}
) {
  return renderSponsorshipEmail(
    {
      id: "dispatch",
      audience: emailType === "internal_invoice" ? "finance" : "sponsor",
      emailType,
      recipientEmail: "sponsor@example.com",
      recipientName: "Ada",
      subject: "ignored",
      message: "ignored",
      attempts: 1,
      context,
      ...overrides,
    },
    BRAND
  )
}

const opens = formatEmailDateTime(STARTS_AT)
const closes = formatEmailDateTime(ENDS_AT)

describe("renderSponsorshipEmail golden text parity", () => {
  test("auction_scheduled keeps its title, schedule stack, format link and footnote", () => {
    const { subject, text } = render("auction_scheduled", {
      competitionName: "Dublin Open",
      portalUrl: "https://sponsors.example.com",
      startsAt: STARTS_AT,
      endsAt: ENDS_AT,
      framework: "ebay_proxy",
      frameworkGuideUrl: "https://sponsors.example.com/guide",
      startPriceCents: 5_000,
      currency: "EUR",
    })
    expect(subject).toBe("Dublin Open: bidding opening soon")
    expect(text).toBe(
      [
        "Dublin Open: bidding opening soon",
        `Hi Ada, bidding for Dublin Open sponsorship will open on ${opens}.`,
        [
          "Competition: Dublin Open",
          `Bidding opens: ${opens}`,
          `Bidding closes: ${closes}`,
          "Auction format: Proxy bidding (https://sponsors.example.com/guide)",
          "Starting price: €50.00",
        ].join("\n"),
        "View in portal: https://sponsors.example.com",
        "You will receive another email when bidding opens. You can also check the sponsor portal at any time.",
        "Questions? Contact support@example.com.",
        "Speedcubing Ireland",
      ].join("\n\n")
    )
  })

  test("auction_active_reminder carries bid status, format guidance and anti-sniping note", () => {
    const { subject, text } = render("auction_active_reminder", {
      competitionName: "Cork Open",
      portalUrl: "https://sponsors.example.com",
      endsAt: ENDS_AT,
      framework: "ebay_proxy",
      frameworkGuideUrl: "https://sponsors.example.com/guide",
      sponsorHasBid: true,
    })
    expect(subject).toBe("Cork Open: bidding closes in 1 hour")
    expect(text).toBe(
      [
        "Cork Open: bidding closes in 1 hour",
        "Hi Ada, bidding for Cork Open sponsorship closes in approximately 1 hour.",
        [
          "Competition: Cork Open",
          `Bidding closes: ${closes}`,
          "Auction format: Proxy bidding (https://sponsors.example.com/guide)",
        ].join("\n"),
        "You have a bid in place.",
        "View in portal: https://sponsors.example.com",
        "Note: anti-sniping rules may extend the closing time if a bid is placed in the final minutes.",
        "Questions? Contact support@example.com.",
        "Speedcubing Ireland",
      ].join("\n\n")
    )
  })

  test("auction_closed_winner states the winning bid and confirmed status", () => {
    const { subject, text, html } = render("auction_closed_winner", {
      competitionName: "Galway Open",
      portalUrl: "https://sponsors.example.com/auctions/1",
      settlementAmountCents: 12_500,
      currency: "EUR",
    })
    expect(subject).toBe("Galway Open: you are the confirmed sponsor")
    expect(text).toBe(
      [
        "You won Galway Open",
        "Hi Ada, Congratulations. Your winning bid is €125.00. The Sponsorship Team will follow up with invoice details.",
        [
          "Competition: Galway Open",
          "Status: Winner confirmed",
          "Winning bid: €125.00",
        ].join("\n"),
        "View result: https://sponsors.example.com/auctions/1",
        "You can revisit this auction at any time in the sponsor portal.",
        "Questions? Contact support@example.com.",
        "Speedcubing Ireland",
      ].join("\n\n")
    )
    expect(html).toContain("<h1>You won Galway Open</h1>")
    expect(html).toContain("<td>€125.00</td>")
    expect(html).toContain(
      '<a class="cta" href="https://sponsors.example.com/auctions/1">View result</a>'
    )
  })

  test("invite restores getting-started steps and portal CTA", () => {
    const { subject, text } = render(
      "invite",
      { portalUrl: "https://sponsors.example.com" },
      { recipientName: "Grace" }
    )
    expect(subject).toBe("Sponsor portal access")
    expect(text).toBe(
      [
        "Sponsor portal access",
        "Hi Grace, your sponsor portal account is ready.",
        "1) Open the sponsor portal using the button below.",
        "2) Sign in using the one-time email code we send you.",
        "You can reuse this link for future bids.",
        "Open sponsor portal: https://sponsors.example.com",
        "Questions? Contact support@example.com.",
        "Speedcubing Ireland",
      ].join("\n\n")
    )
  })

  test("internal_invoice routes finance to admin with next steps, with and without a winner", () => {
    const withWinner = render("internal_invoice", {
      competitionName: "Invoice Open",
      adminUrl: "https://admin.example.com/sponsorship",
      settlementAmountCents: 12_500,
      winnerSponsorName: "Winner Ltd",
      currency: "EUR",
    })
    expect(withWinner.subject).toBe(
      "Invoice Open: sponsorship invoice follow-up required"
    )
    expect(withWinner.text).toBe(
      [
        "Invoice follow-up required",
        "Please review the sponsorship outcome and arrange invoicing in HQ.",
        [
          "Competition: Invoice Open",
          "Winner confirmed: Winner Ltd",
          "Winning bid: €125.00",
        ].join("\n"),
        "1) Confirm sponsorship status on the competition record.",
        "2) Send invoice and payment instructions.",
        "3) Record follow-up actions in HQ.",
        "Open sponsorship admin: https://admin.example.com/sponsorship",
        "Questions? Contact support@example.com.",
        "Speedcubing Ireland",
      ].join("\n\n")
    )

    const noWinner = render("internal_invoice", {
      competitionName: "Invoice Open",
      adminUrl: "https://admin.example.com/sponsorship",
    })
    expect(noWinner.text).toContain("No winner: No winning sponsor")
    expect(noWinner.text).not.toContain("€0.00")
    expect(noWinner.text).not.toContain("Winning bid")
  })
})

describe("renderSponsorshipEmail rendering details", () => {
  test("escapes HTML in dynamic values", () => {
    const { html } = render("auction_closed_winner", {
      competitionName: "A & B <Open>",
      portalUrl: "https://sponsors.example.com",
    })
    expect(html).toContain("A &amp; B &lt;Open&gt;")
    expect(html).not.toContain("<Open>")
  })

  test("omits the CTA line when no link is resolved", () => {
    const { text, html } = render("auction_closed_none", {
      competitionName: "No Link Open",
    })
    expect(text).not.toContain("View auction:")
    expect(html).not.toContain('class="cta"')
  })

  test("formatEmailDateTime includes Ireland timezone across DST", () => {
    expect(formatEmailDateTime(STARTS_AT)).toContain("Ireland time")
    expect(formatEmailDateTime(ENDS_AT)).toContain("Ireland time")
    expect(formatEmailDateTime(STARTS_AT)).toContain("2 Jan 2027")
    expect(formatEmailDateTime(ENDS_AT)).toContain("2 Jul 2027")
  })
})
