import {
  resolveProxyState,
  resolveSealedOutcome,
  type IncrementBracket,
} from "./bidding"
import {
  isProxyAuctionFramework,
  sealedAuctionPricingRule,
  type SponsorshipAuctionFramework,
} from "./auction-framework"

export interface AuctionStateRecord<TSponsorId extends string = string> {
  framework: SponsorshipAuctionFramework
  startPriceCents: number
  currentPriceCents?: number
  currentLeaderSponsorId?: TSponsorId
  currentLeaderMaxCents?: number
  proxyIncrementBrackets?: readonly IncrementBracket[]
}

export interface BidIntentRecord<
  TSponsorId extends string = string,
  TIntentId extends string = string,
> {
  _id: TIntentId
  _creationTime: number
  sponsorId: TSponsorId
  amountCents: number
  maxAmountCents?: number
  createdAt: number
}

const emptyBidState = {
  currentPriceCents: undefined,
  currentLeaderSponsorId: undefined,
  currentLeaderMaxCents: undefined,
} as const

export type AuctionOutcome<
  TSponsorId extends string = string,
  TIntentId extends string = string,
> =
  | { kind: "no_winner" }
  | {
      kind: "winner"
      winnerSponsorId: TSponsorId
      winningBidId: TIntentId
      settlementAmountCents: number
    }

export function compareBidIntentChronology(
  a: BidIntentRecord,
  b: BidIntentRecord
): number {
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt
  if (a._creationTime !== b._creationTime) {
    return a._creationTime - b._creationTime
  }
  return 0
}

export function compareBidIntentChronologyWithIdTieBreak(
  a: BidIntentRecord,
  b: BidIntentRecord
): number {
  const chronology = compareBidIntentChronology(a, b)
  if (chronology !== 0) return chronology
  return a._id.localeCompare(b._id)
}

export function latestBidIntentBySponsor<
  TSponsorId extends string,
  TIntentId extends string,
>(
  intents: BidIntentRecord<TSponsorId, TIntentId>[],
  compare: (
    a: BidIntentRecord<TSponsorId, TIntentId>,
    b: BidIntentRecord<TSponsorId, TIntentId>
  ) => number = compareBidIntentChronologyWithIdTieBreak
): Map<TSponsorId, BidIntentRecord<TSponsorId, TIntentId>> {
  const latestIntentBySponsor = new Map<
    TSponsorId,
    BidIntentRecord<TSponsorId, TIntentId>
  >()
  for (const intent of intents) {
    const latestIntent = latestIntentBySponsor.get(intent.sponsorId)
    if (!latestIntent || compare(intent, latestIntent) > 0) {
      latestIntentBySponsor.set(intent.sponsorId, intent)
    }
  }
  return latestIntentBySponsor
}

export function buildProxyContenders<
  TSponsorId extends string,
  TIntentId extends string,
>(
  intents: BidIntentRecord<TSponsorId, TIntentId>[],
  compare: (
    a: BidIntentRecord<TSponsorId, TIntentId>,
    b: BidIntentRecord<TSponsorId, TIntentId>
  ) => number = compareBidIntentChronologyWithIdTieBreak
): {
  sponsorId: TSponsorId
  maxAmountCents: number
  firstMaxSetAt: number
  firstMaxSetOrder: number
}[] {
  const contenderBySponsorId = new Map<
    TSponsorId,
    {
      firstMaxSetAt: number
      firstMaxSetOrder: number
      maxAmountCents: number
    }
  >()
  for (const [index, intent] of [...intents].sort(compare).entries()) {
    const maxAmountCents = intent.maxAmountCents ?? intent.amountCents
    const existingContender = contenderBySponsorId.get(intent.sponsorId)
    if (!existingContender) {
      contenderBySponsorId.set(intent.sponsorId, {
        maxAmountCents,
        firstMaxSetAt: intent.createdAt,
        firstMaxSetOrder: index,
      })
      continue
    }
    const maxChanged = existingContender.maxAmountCents !== maxAmountCents
    contenderBySponsorId.set(intent.sponsorId, {
      maxAmountCents,
      firstMaxSetAt: maxChanged
        ? intent.createdAt
        : existingContender.firstMaxSetAt,
      firstMaxSetOrder: maxChanged ? index : existingContender.firstMaxSetOrder,
    })
  }
  return [...contenderBySponsorId.entries()].map(([sponsorId, contender]) => ({
    sponsorId,
    maxAmountCents: contender.maxAmountCents,
    firstMaxSetAt: contender.firstMaxSetAt,
    firstMaxSetOrder: contender.firstMaxSetOrder,
  }))
}

function toSealedBidInputs<TSponsorId extends string, TIntentId extends string>(
  validIntents: BidIntentRecord<TSponsorId, TIntentId>[]
) {
  return validIntents.map((intent) => ({
    intentId: intent._id,
    sponsorId: intent.sponsorId,
    amountCents: intent.amountCents,
    createdAt: intent.createdAt,
    createdOrder: intent._creationTime,
  }))
}

function resolveSealedLeader<
  TSponsorId extends string,
  TIntentId extends string,
>(
  auction: AuctionStateRecord<TSponsorId>,
  validIntents: BidIntentRecord<TSponsorId, TIntentId>[]
) {
  const sealedState = resolveSealedOutcome(toSealedBidInputs(validIntents), {
    pricing: sealedAuctionPricingRule(auction.framework),
    reservePriceCents: auction.startPriceCents,
  })
  if (!sealedState) return null

  const leaderIntent = validIntents.find(
    (intent) => intent._id === sealedState.leaderIntentId
  )
  if (!leaderIntent) return null

  return { sealedState, leaderIntent }
}

export function resolveAuctionBidState<
  TSponsorId extends string,
  TIntentId extends string,
>(args: {
  auction: AuctionStateRecord<TSponsorId>
  validIntents: BidIntentRecord<TSponsorId, TIntentId>[]
}): Pick<
  AuctionStateRecord<TSponsorId>,
  "currentLeaderMaxCents" | "currentLeaderSponsorId" | "currentPriceCents"
> {
  if (args.validIntents.length === 0) {
    return { ...emptyBidState }
  }

  if (!isProxyAuctionFramework(args.auction.framework)) {
    const sealed = resolveSealedLeader<TSponsorId, TIntentId>(
      args.auction,
      args.validIntents
    )
    if (!sealed) return { ...emptyBidState }

    return {
      currentPriceCents: sealed.sealedState.leaderBidCents,
      currentLeaderSponsorId: sealed.leaderIntent.sponsorId,
      currentLeaderMaxCents: sealed.sealedState.leaderBidCents,
    }
  }

  const state = resolveProxyState(
    buildProxyContenders<TSponsorId, TIntentId>(args.validIntents),
    args.auction.startPriceCents,
    args.auction.proxyIncrementBrackets
  )
  if (!state) return { ...emptyBidState }

  return {
    currentPriceCents: state.currentPriceCents,
    currentLeaderSponsorId: state.leaderSponsorId,
    currentLeaderMaxCents: state.leaderMaxCents,
  }
}

/**
 * Canonical reduction of one sponsor's current standing in an auction.
 *
 * Maintaining one of these per (auction, sponsor) lets the money path resolve
 * leader/price/settlement from a set bounded by sponsor count instead of
 * replaying the unbounded append-only `bidIntents` history on every write
 * (which previously truncated at 1,000 rows). The fields mirror exactly what
 * {@link buildProxyContenders} and {@link resolveSealedOutcome} derive per
 * sponsor, so resolving from these states is equivalent to resolving from the
 * full valid-intent history.
 */
export interface SponsorBidState<
  TSponsorId extends string = string,
  TIntentId extends string = string,
> {
  sponsorId: TSponsorId
  /** The sponsor's chronologically latest valid intent. */
  latestIntentId: TIntentId
  latestAmountCents: number
  latestCreatedAt: number
  /** Insertion order of the latest intent (its `_creationTime`). */
  latestCreationOrder: number
  /** Current proxy ceiling: the latest intent's max (or amount when manual). */
  maxAmountCents: number
  /** When the sponsor first transitioned into the current {@link maxAmountCents}. */
  firstMaxSetAt: number
  /** Insertion order of the intent that set the current max (its `_creationTime`). */
  firstMaxSetOrder: number
}

/** A single newly-recorded intent, reduced for {@link nextSponsorBidState}. */
export interface BidIntentReduction<
  TSponsorId extends string = string,
  TIntentId extends string = string,
> {
  intentId: TIntentId
  sponsorId: TSponsorId
  amountCents: number
  maxAmountCents?: number
  createdAt: number
  creationOrder: number
}

/**
 * Fold a newly-placed intent into the sponsor's running state. Because intents
 * always arrive in monotonically increasing chronological order, this exactly
 * reproduces the per-sponsor reduction that {@link buildProxyContenders}
 * performs over the full sorted history.
 */
export function nextSponsorBidState<
  TSponsorId extends string,
  TIntentId extends string,
>(
  previous: SponsorBidState<TSponsorId, TIntentId> | undefined,
  intent: BidIntentReduction<TSponsorId, TIntentId>
): SponsorBidState<TSponsorId, TIntentId> {
  const maxAmountCents = intent.maxAmountCents ?? intent.amountCents
  const maxChanged =
    previous === undefined || previous.maxAmountCents !== maxAmountCents
  return {
    sponsorId: intent.sponsorId,
    latestIntentId: intent.intentId,
    latestAmountCents: intent.amountCents,
    latestCreatedAt: intent.createdAt,
    latestCreationOrder: intent.creationOrder,
    maxAmountCents,
    firstMaxSetAt: maxChanged ? intent.createdAt : previous.firstMaxSetAt,
    firstMaxSetOrder: maxChanged
      ? intent.creationOrder
      : previous.firstMaxSetOrder,
  }
}

export function sponsorBidStatesToProxyContenders<
  TSponsorId extends string,
  TIntentId extends string,
>(states: SponsorBidState<TSponsorId, TIntentId>[]) {
  return states.map((state) => ({
    sponsorId: state.sponsorId,
    maxAmountCents: state.maxAmountCents,
    firstMaxSetAt: state.firstMaxSetAt,
    firstMaxSetOrder: state.firstMaxSetOrder,
  }))
}

function sponsorBidStatesToSealedInputs<
  TSponsorId extends string,
  TIntentId extends string,
>(states: SponsorBidState<TSponsorId, TIntentId>[]) {
  return states.map((state) => ({
    intentId: state.latestIntentId,
    sponsorId: state.sponsorId,
    amountCents: state.latestAmountCents,
    createdAt: state.latestCreatedAt,
    createdOrder: state.latestCreationOrder,
  }))
}

/** Leader/price projection from canonical per-sponsor states. */
export function resolveAuctionBidStateFromSponsorStates<
  TSponsorId extends string,
  TIntentId extends string,
>(args: {
  auction: AuctionStateRecord<TSponsorId>
  states: SponsorBidState<TSponsorId, TIntentId>[]
}): Pick<
  AuctionStateRecord<TSponsorId>,
  "currentLeaderMaxCents" | "currentLeaderSponsorId" | "currentPriceCents"
> {
  if (args.states.length === 0) {
    return { ...emptyBidState }
  }

  if (!isProxyAuctionFramework(args.auction.framework)) {
    const sealed = resolveSealedOutcome(
      sponsorBidStatesToSealedInputs(args.states),
      {
        pricing: sealedAuctionPricingRule(args.auction.framework),
        reservePriceCents: args.auction.startPriceCents,
      }
    )
    if (!sealed) return { ...emptyBidState }
    return {
      currentPriceCents: sealed.leaderBidCents,
      currentLeaderSponsorId: sealed.leaderSponsorId,
      currentLeaderMaxCents: sealed.leaderBidCents,
    }
  }

  const state = resolveProxyState(
    sponsorBidStatesToProxyContenders(args.states),
    args.auction.startPriceCents,
    args.auction.proxyIncrementBrackets
  )
  if (!state) return { ...emptyBidState }
  return {
    currentPriceCents: state.currentPriceCents,
    currentLeaderSponsorId: state.leaderSponsorId,
    currentLeaderMaxCents: state.leaderMaxCents,
  }
}

/** Final outcome (winner/settlement) from canonical per-sponsor states. */
export function resolveAuctionOutcomeFromSponsorStates<
  TSponsorId extends string,
  TIntentId extends string,
>(args: {
  auction: AuctionStateRecord<TSponsorId>
  states: SponsorBidState<TSponsorId, TIntentId>[]
}): AuctionOutcome<TSponsorId, TIntentId> {
  if (args.states.length === 0) {
    return { kind: "no_winner" }
  }

  if (!isProxyAuctionFramework(args.auction.framework)) {
    const sealed = resolveSealedOutcome(
      sponsorBidStatesToSealedInputs(args.states),
      {
        pricing: sealedAuctionPricingRule(args.auction.framework),
        reservePriceCents: args.auction.startPriceCents,
      }
    )
    if (!sealed) return { kind: "no_winner" }
    return {
      kind: "winner",
      winnerSponsorId: sealed.leaderSponsorId,
      winningBidId: sealed.leaderIntentId,
      settlementAmountCents: sealed.settlementBidCents,
    }
  }

  const state = resolveProxyState(
    sponsorBidStatesToProxyContenders(args.states),
    args.auction.startPriceCents,
    args.auction.proxyIncrementBrackets
  )
  if (!state) return { kind: "no_winner" }
  const winner = args.states.find(
    (candidate) => candidate.sponsorId === state.leaderSponsorId
  )
  if (!winner) {
    throw new Error("Proxy auction winner is missing its winning bid intent.")
  }
  return {
    kind: "winner",
    winnerSponsorId: state.leaderSponsorId,
    winningBidId: winner.latestIntentId,
    settlementAmountCents: state.currentPriceCents,
  }
}

export function resolveAuctionOutcome<
  TSponsorId extends string,
  TIntentId extends string,
>(args: {
  auction: AuctionStateRecord<TSponsorId>
  validIntents: BidIntentRecord<TSponsorId, TIntentId>[]
}): AuctionOutcome<TSponsorId, TIntentId> {
  if (args.validIntents.length === 0) {
    return { kind: "no_winner" }
  }

  if (!isProxyAuctionFramework(args.auction.framework)) {
    const sealed = resolveSealedLeader<TSponsorId, TIntentId>(
      args.auction,
      args.validIntents
    )
    if (!sealed) return { kind: "no_winner" }

    return {
      kind: "winner",
      winnerSponsorId: sealed.leaderIntent.sponsorId,
      winningBidId: sealed.leaderIntent._id,
      settlementAmountCents: sealed.sealedState.settlementBidCents,
    }
  }

  const state = resolveProxyState(
    buildProxyContenders<TSponsorId, TIntentId>(args.validIntents),
    args.auction.startPriceCents,
    args.auction.proxyIncrementBrackets
  )
  if (!state) return { kind: "no_winner" }

  const winnerIntent = latestBidIntentBySponsor<TSponsorId, TIntentId>(
    args.validIntents
  ).get(state.leaderSponsorId)
  if (!winnerIntent) {
    throw new Error("Proxy auction winner is missing its winning bid intent.")
  }
  return {
    kind: "winner",
    winnerSponsorId: state.leaderSponsorId,
    winningBidId: winnerIntent._id,
    settlementAmountCents: state.currentPriceCents,
  }
}
