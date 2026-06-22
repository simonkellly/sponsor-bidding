import { describe, expect, test } from "vitest"
import {
  compareBidIntentChronologyWithIdTieBreak,
  nextSponsorBidState,
  resolveAuctionBidState,
  resolveAuctionBidStateFromSponsorStates,
  resolveAuctionOutcome,
  resolveAuctionOutcomeFromSponsorStates,
  type AuctionStateRecord,
  type BidIntentRecord,
  type SponsorBidState,
} from "./auction-state"

type AuctionDoc = AuctionStateRecord
type IntentDoc = BidIntentRecord & {
  mode: "manual" | "proxy"
  isValid: boolean
}

function makeAuction(overrides: Partial<AuctionDoc> = {}): AuctionDoc {
  return {
    framework: "ebay_proxy",
    startPriceCents: 1000,
    ...overrides,
  }
}

function makeIntent(
  id: string,
  sponsorId: string,
  maxAmountCents: number,
  overrides: Partial<IntentDoc> = {}
): IntentDoc {
  const now = Date.now()
  return {
    _id: id,
    _creationTime: now,
    sponsorId,
    mode: "proxy",
    amountCents: maxAmountCents,
    maxAmountCents,
    isValid: true,
    createdAt: now,
    ...overrides,
  }
}

describe("resolveAuctionOutcome — proxy auctions", () => {
  test("winner always carries a defined settlement", () => {
    const auction = makeAuction()
    const intents = [makeIntent("i1", "sA", 5000), makeIntent("i2", "sB", 3000)]

    const outcome = resolveAuctionOutcome({ auction, validIntents: intents })

    expect(outcome.kind).toBe("winner")
    if (outcome.kind !== "winner") throw new Error("expected winner")
    expect(outcome.winnerSponsorId).toBe("sA")
    expect(outcome.winningBidId).toBe("i1")
    expect(outcome.settlementAmountCents).toBeTypeOf("number")
    expect(outcome.settlementAmountCents).toBeGreaterThan(0)
  })

  test("ignores stale denormalized currentLeaderSponsorId / currentPriceCents", () => {
    const auction = makeAuction({
      currentLeaderSponsorId: "ghost",
      currentPriceCents: 999_999,
    })
    const intents = [makeIntent("i1", "sA", 5000), makeIntent("i2", "sB", 3000)]

    const outcome = resolveAuctionOutcome({ auction, validIntents: intents })

    expect(outcome.kind).toBe("winner")
    if (outcome.kind !== "winner") throw new Error("expected winner")
    expect(outcome.winnerSponsorId).toBe("sA")
    expect(outcome.settlementAmountCents).not.toBe(999_999)
    expect(outcome.settlementAmountCents).toBeLessThanOrEqual(5000)
    expect(outcome.winningBidId).toBe("i1")
  })

  test("no valid intents yields no winner", () => {
    const noIntents: IntentDoc[] = []
    const outcome = resolveAuctionOutcome({
      auction: makeAuction(),
      validIntents: noIntents,
    })
    expect(outcome).toEqual({ kind: "no_winner" })
  })
})

describe("resolveAuctionOutcome — sealed auctions", () => {
  test("first-price winner always carries exact settlement and winning bid", () => {
    const auction = makeAuction({ framework: "first_sealed" })
    const intents = [
      makeIntent("i1", "sA", 5000, { mode: "manual" }),
      makeIntent("i2", "sB", 3000, { mode: "manual" }),
    ]

    const outcome = resolveAuctionOutcome({ auction, validIntents: intents })

    expect(outcome.kind).toBe("winner")
    if (outcome.kind !== "winner") throw new Error("expected winner")
    expect(outcome.winnerSponsorId).toBe("sA")
    expect(outcome.winningBidId).toBe("i1")
    expect(outcome.settlementAmountCents).toBe(5000)
  })

  test("vickrey winner carries the winning bid id and second-price settlement", () => {
    const auction = makeAuction({ framework: "vickrey", startPriceCents: 1000 })
    const intents = [
      makeIntent("i1", "sA", 5000, { mode: "manual" }),
      makeIntent("i2", "sB", 3000, { mode: "manual" }),
    ]

    const outcome = resolveAuctionOutcome({ auction, validIntents: intents })

    expect(outcome.kind).toBe("winner")
    if (outcome.kind !== "winner") throw new Error("expected winner")
    expect(outcome.winnerSponsorId).toBe("sA")
    expect(outcome.winningBidId).toBe("i1")
    expect(outcome.settlementAmountCents).toBe(3000)
  })
})

// Folds intents in chronological order exactly as the bid mutation does, so
// the resulting per-sponsor states stand in for the canonical `auctionSponsorBids`
// records persisted at write time.
function foldSponsorStates(intents: IntentDoc[]): SponsorBidState[] {
  const ordered = [...intents].sort(compareBidIntentChronologyWithIdTieBreak)
  const bySponsor = new Map<string, SponsorBidState>()
  for (const intent of ordered) {
    bySponsor.set(
      intent.sponsorId,
      nextSponsorBidState(bySponsor.get(intent.sponsorId), {
        intentId: intent._id,
        sponsorId: intent.sponsorId,
        amountCents: intent.amountCents,
        maxAmountCents: intent.maxAmountCents,
        createdAt: intent.createdAt,
        creationOrder: intent._creationTime,
      })
    )
  }
  return [...bySponsor.values()]
}

describe("canonical per-sponsor states match full-history replay", () => {
  const base = Date.now()
  const scenarios: {
    name: string
    auction: AuctionDoc
    intents: IntentDoc[]
  }[] = [
    {
      name: "proxy: escalating maxes with an equal-max tie",
      auction: makeAuction({ framework: "ebay_proxy" }),
      intents: [
        makeIntent("i1", "sA", 2000, {
          createdAt: base + 1,
          _creationTime: base + 1,
        }),
        makeIntent("i2", "sB", 3000, {
          createdAt: base + 2,
          _creationTime: base + 2,
        }),
        makeIntent("i3", "sA", 5000, {
          createdAt: base + 3,
          _creationTime: base + 3,
        }),
        makeIntent("i4", "sB", 5000, {
          createdAt: base + 4,
          _creationTime: base + 4,
        }),
        makeIntent("i5", "sA", 5000, {
          createdAt: base + 5,
          _creationTime: base + 5,
        }),
      ],
    },
    {
      name: "proxy: sponsor lowers then re-raises max",
      auction: makeAuction({ framework: "ebay_proxy" }),
      intents: [
        makeIntent("i1", "sA", 4000, {
          createdAt: base + 1,
          _creationTime: base + 1,
        }),
        makeIntent("i2", "sB", 6000, {
          createdAt: base + 2,
          _creationTime: base + 2,
        }),
        makeIntent("i3", "sA", 2000, {
          createdAt: base + 3,
          _creationTime: base + 3,
        }),
        makeIntent("i4", "sA", 6000, {
          createdAt: base + 4,
          _creationTime: base + 4,
        }),
      ],
    },
    {
      name: "sealed first-price: latest replacement bid per sponsor wins",
      auction: makeAuction({ framework: "first_sealed" }),
      intents: [
        makeIntent("i1", "sA", 5000, {
          mode: "manual",
          createdAt: base + 1,
          _creationTime: base + 1,
        }),
        makeIntent("i2", "sA", 4000, {
          mode: "manual",
          createdAt: base + 2,
          _creationTime: base + 2,
        }),
        makeIntent("i3", "sB", 3000, {
          mode: "manual",
          createdAt: base + 3,
          _creationTime: base + 3,
        }),
      ],
    },
    {
      name: "sealed vickrey: second-price settlement on latest bids",
      auction: makeAuction({ framework: "vickrey" }),
      intents: [
        makeIntent("i1", "sA", 9000, {
          mode: "manual",
          createdAt: base + 1,
          _creationTime: base + 1,
        }),
        makeIntent("i2", "sB", 7000, {
          mode: "manual",
          createdAt: base + 2,
          _creationTime: base + 2,
        }),
        makeIntent("i3", "sB", 8000, {
          mode: "manual",
          createdAt: base + 3,
          _creationTime: base + 3,
        }),
      ],
    },
  ]

  for (const scenario of scenarios) {
    test(scenario.name, () => {
      const states = foldSponsorStates(scenario.intents)
      expect(
        resolveAuctionOutcomeFromSponsorStates({
          auction: scenario.auction,
          states,
        })
      ).toEqual(
        resolveAuctionOutcome({
          auction: scenario.auction,
          validIntents: scenario.intents,
        })
      )
      expect(
        resolveAuctionBidStateFromSponsorStates({
          auction: scenario.auction,
          states,
        })
      ).toEqual(
        resolveAuctionBidState({
          auction: scenario.auction,
          validIntents: scenario.intents,
        })
      )
    })
  }

  test("stays correct past the former 1,000-intent read cap", () => {
    const auction = makeAuction({ framework: "ebay_proxy" })
    const intents: IntentDoc[] = []
    // 1,200 escalating bids alternating between two sponsors; the decisive
    // highest bids land well beyond the old 1,000-row truncation boundary.
    for (let index = 0; index < 1_200; index++) {
      const sponsorId = index % 2 === 0 ? "sA" : "sB"
      intents.push(
        makeIntent(`i${String(index)}`, sponsorId, 2_000 + index * 10, {
          createdAt: base + index,
          _creationTime: base + index,
        })
      )
    }
    const states = foldSponsorStates(intents)
    const outcome = resolveAuctionOutcomeFromSponsorStates({ auction, states })
    const replayed = resolveAuctionOutcome({ auction, validIntents: intents })
    expect(outcome).toEqual(replayed)
    // The last bid (index 1199, sponsor sB, max 13_990) must win — proving the
    // result reflects history past the former cap rather than a stale prefix.
    expect(outcome.kind).toBe("winner")
    if (outcome.kind !== "winner") throw new Error("expected winner")
    expect(outcome.winnerSponsorId).toBe("sB")
  })
})
