/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    admin: {
      auctions: {
        closeAuction: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; auctionId: string },
          { settlementAmountCents?: number; winnerSponsorId?: string },
          Name
        >;
        createAuction: FunctionReference<
          "mutation",
          "internal",
          {
            actorKey: string;
            antiSnipingExtendMs: number;
            antiSnipingWindowMs: number;
            competitionKey: string;
            competitionSnapshot: {
              fetchedAt: number;
              source: "host" | "wca" | "manual";
              summary: {
                address: string;
                competitorLimit?: number;
                endDate: string;
                eventIds: Array<string>;
                latitude?: number;
                longitude?: number;
                name: string;
                startDate: string;
              };
            };
            currency: string;
            endsAt: number;
            framework: "first_sealed" | "vickrey" | "ebay_proxy";
            invitedSponsorIds: Array<string>;
            proxyIncrementBrackets: Array<{
              incrementCents: number;
              maxCents: number | null;
              minCents: number;
            }>;
            startPriceCents: number;
            startsAt: number;
          },
          string,
          Name
        >;
        getAuction: FunctionReference<
          "query",
          "internal",
          { auctionId: string },
          {
            auction: {
              antiSnipingExtendMs: number;
              antiSnipingWindowMs: number;
              competitionKey: string;
              competitionName: string;
              competitionSnapshot: {
                fetchedAt: number;
                source: "host" | "wca" | "manual";
                summary: {
                  address: string;
                  competitorLimit?: number;
                  endDate: string;
                  eventIds: Array<string>;
                  latitude?: number;
                  longitude?: number;
                  name: string;
                  startDate: string;
                };
              };
              currency: string;
              currentLeaderSponsorId?: string;
              currentPriceCents?: number;
              endsAt: number;
              framework: "first_sealed" | "vickrey" | "ebay_proxy";
              id: string;
              invitedSponsorIds: Array<string>;
              proxyIncrementBrackets: Array<{
                incrementCents: number;
                maxCents: number | null;
                minCents: number;
              }>;
              settlementAmountCents?: number;
              startPriceCents: number;
              startsAt: number;
              state: "draft" | "scheduled" | "active" | "closed";
              updatedAt: number;
              winnerSponsorId?: string;
            };
            eventCount: number;
            intentCount: number;
            sponsorOutcomes: Array<{
              isInvited: boolean;
              isWinner: boolean;
              latestValidBidAt?: number;
              latestValidBidCents?: number;
              latestValidBidMode?: "manual" | "proxy";
              sponsorId: string;
              totalBidCount: number;
              validBidCount: number;
            }>;
          } | null,
          Name
        >;
        listAuctions: FunctionReference<
          "query",
          "internal",
          {},
          Array<{
            antiSnipingExtendMs: number;
            antiSnipingWindowMs: number;
            competitionKey: string;
            competitionName: string;
            competitionSnapshot: {
              fetchedAt: number;
              source: "host" | "wca" | "manual";
              summary: {
                address: string;
                competitorLimit?: number;
                endDate: string;
                eventIds: Array<string>;
                latitude?: number;
                longitude?: number;
                name: string;
                startDate: string;
              };
            };
            currency: string;
            currentLeaderSponsorId?: string;
            currentPriceCents?: number;
            endsAt: number;
            framework: "first_sealed" | "vickrey" | "ebay_proxy";
            id: string;
            invitedSponsorIds: Array<string>;
            proxyIncrementBrackets: Array<{
              incrementCents: number;
              maxCents: number | null;
              minCents: number;
            }>;
            settlementAmountCents?: number;
            startPriceCents: number;
            startsAt: number;
            state: "draft" | "scheduled" | "active" | "closed";
            updatedAt: number;
            winnerSponsorId?: string;
          }>,
          Name
        >;
        publishAuction: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; auctionId: string },
          "scheduled" | "active",
          Name
        >;
        removeAuction: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; auctionId: string },
          null,
          Name
        >;
        setAuctionSnapshot: FunctionReference<
          "mutation",
          "internal",
          {
            auctionId: string;
            onlyIfNotWca?: boolean;
            snapshot: {
              fetchedAt: number;
              source: "host" | "wca" | "manual";
              summary: {
                address: string;
                competitorLimit?: number;
                endDate: string;
                eventIds: Array<string>;
                latitude?: number;
                longitude?: number;
                name: string;
                startDate: string;
              };
            };
          },
          null,
          Name
        >;
        updateAuction: FunctionReference<
          "mutation",
          "internal",
          {
            actorKey: string;
            antiSnipingExtendMs?: number;
            antiSnipingWindowMs?: number;
            auctionId: string;
            competitionSnapshot?: {
              fetchedAt: number;
              source: "host" | "wca" | "manual";
              summary: {
                address: string;
                competitorLimit?: number;
                endDate: string;
                eventIds: Array<string>;
                latitude?: number;
                longitude?: number;
                name: string;
                startDate: string;
              };
            };
            currency?: string;
            endsAt?: number;
            framework?: "first_sealed" | "vickrey" | "ebay_proxy";
            invitedSponsorIds?: Array<string>;
            proxyIncrementBrackets?: Array<{
              incrementCents: number;
              maxCents: number | null;
              minCents: number;
            }>;
            startPriceCents?: number;
            startsAt?: number;
          },
          null,
          Name
        >;
      };
      competitions: {
        getCompetitionSponsorshipStatus: FunctionReference<
          "query",
          "internal",
          { competitionKey: string },
          {
            competitionKey: string;
            settlementAmountCents?: number;
            source: "auction" | "manual" | "none";
            sponsorId?: string;
            sponsorName?: string;
            status: "not_offered" | "bidding" | "none" | "sponsor";
          },
          Name
        >;
        setCompetitionSponsorshipOverride: FunctionReference<
          "mutation",
          "internal",
          {
            actorKey: string;
            competitionKey: string;
            snapshot?: {
              fetchedAt: number;
              source: "host" | "wca" | "manual";
              summary: {
                address: string;
                competitorLimit?: number;
                endDate: string;
                eventIds: Array<string>;
                latitude?: number;
                longitude?: number;
                name: string;
                startDate: string;
              };
            };
            sponsorId?: string;
            status: "not_offered" | "bidding" | "none" | "sponsor" | null;
          },
          null,
          Name
        >;
      };
      contacts: {
        createContact: FunctionReference<
          "mutation",
          "internal",
          {
            actorKey: string;
            authUserId?: string;
            canBid: boolean;
            email: string;
            name: string;
            portalAccess: boolean;
            receivesCc: boolean;
            sponsorId: string;
          },
          string,
          Name
        >;
        getContact: FunctionReference<
          "query",
          "internal",
          { contactId: string },
          {
            active: boolean;
            authUserId?: string;
            canBid: boolean;
            email: string;
            id: string;
            isPrimary: boolean;
            lastAccessEmailSentAt?: number;
            name: string;
            portalAccess: boolean;
            receivesCc: boolean;
            sponsorId: string;
          } | null,
          Name
        >;
        listContacts: FunctionReference<
          "query",
          "internal",
          { sponsorId: string },
          Array<{
            active: boolean;
            authUserId?: string;
            canBid: boolean;
            email: string;
            id: string;
            isPrimary: boolean;
            lastAccessEmailSentAt?: number;
            name: string;
            portalAccess: boolean;
            receivesCc: boolean;
            sponsorId: string;
          }>,
          Name
        >;
        sendContactAccessEmail: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; authUserId: string; contactId: string },
          { sentTo: string },
          Name
        >;
        setPrimaryContact: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; contactId: string },
          null,
          Name
        >;
        updateContact: FunctionReference<
          "mutation",
          "internal",
          {
            active?: boolean;
            actorKey: string;
            authUserId?: string;
            canBid?: boolean;
            contactId: string;
            email?: string;
            name?: string;
            portalAccess?: boolean;
            receivesCc?: boolean;
          },
          null,
          Name
        >;
      };
      sponsors: {
        createSponsor: FunctionReference<
          "mutation",
          "internal",
          {
            actorKey: string;
            authUserId?: string;
            avatarUrl?: string;
            email: string;
            name: string;
          },
          string,
          Name
        >;
        ensurePrimaryContact: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; sponsorId: string },
          {
            active: boolean;
            authUserId?: string;
            canBid: boolean;
            email: string;
            id: string;
            isPrimary: boolean;
            lastAccessEmailSentAt?: number;
            name: string;
            portalAccess: boolean;
            receivesCc: boolean;
            sponsorId: string;
          },
          Name
        >;
        getSponsor: FunctionReference<
          "query",
          "internal",
          { sponsorId: string },
          {
            active: boolean;
            authUserId?: string;
            avatarUrl?: string;
            email: string;
            id: string;
            lastAccessEmailSentAt?: number;
            name: string;
            updatedAt: number;
          } | null,
          Name
        >;
        listSponsors: FunctionReference<
          "query",
          "internal",
          {},
          Array<{
            active: boolean;
            authUserId?: string;
            avatarUrl?: string;
            email: string;
            id: string;
            lastAccessEmailSentAt?: number;
            name: string;
            updatedAt: number;
          }>,
          Name
        >;
        sendAccessEmail: FunctionReference<
          "mutation",
          "internal",
          { actorKey: string; authUserId: string; sponsorId: string },
          { sentTo: string },
          Name
        >;
        updateSponsor: FunctionReference<
          "mutation",
          "internal",
          {
            active?: boolean;
            actorKey: string;
            avatarUrl?: string;
            email?: string;
            name?: string;
            sponsorId: string;
          },
          null,
          Name
        >;
      };
    };
    emailOutbox: {
      claim: FunctionReference<
        "mutation",
        "internal",
        { limit: number; now: number },
        Array<{
          attempts: number;
          auctionId?: string;
          audience: "sponsor" | "finance";
          cc?: Array<string>;
          context?: {
            adminUrl?: string;
            antiSnipingEnabled?: boolean;
            competitionName?: string;
            currency?: string;
            endsAt?: number;
            framework?: "first_sealed" | "vickrey" | "ebay_proxy";
            frameworkDescription?: string;
            frameworkGuideUrl?: string;
            portalUrl?: string;
            settlementAmountCents?: number;
            sponsorHasBid?: boolean;
            startPriceCents?: number;
            startsAt?: number;
            winnerSponsorName?: string;
          };
          emailType:
            | "invite"
            | "auction_scheduled"
            | "auction_started"
            | "auction_active_reminder"
            | "auction_ebay_outbid"
            | "auction_closed_winner"
            | "auction_closed_outbid"
            | "auction_closed_none"
            | "internal_invoice";
          id: string;
          message: string;
          processingToken: string;
          recipientEmail?: string;
          recipientName?: string;
          subject: string;
        }>,
        Name
      >;
      complete: FunctionReference<
        "mutation",
        "internal",
        { dispatchId: string; emailId?: string; processingToken: string },
        null,
        Name
      >;
      fail: FunctionReference<
        "mutation",
        "internal",
        { dispatchId: string; message: string; processingToken: string },
        null,
        Name
      >;
    };
    lifecycle: {
      repairSchedules: FunctionReference<
        "mutation",
        "internal",
        {},
        null,
        Name
      >;
    };
    portal: {
      getAuctionForAuthUser: FunctionReference<
        "query",
        "internal",
        { auctionId: string; authUserId: string },
        {
          auction: {
            competitionKey: string;
            competitionName: string;
            competitionSummary: {
              address: string;
              competitorLimit?: number;
              endDate: string;
              eventIds: Array<string>;
              latitude?: number;
              longitude?: number;
              name: string;
              startDate: string;
            };
            competitionSummarySource: "host" | "wca" | "manual";
            currency: string;
            currentPriceCents?: number;
            endsAt: number;
            framework: "first_sealed" | "vickrey" | "ebay_proxy";
            id: string;
            minimumNextBidCents: number;
            settlementAmountCents?: number;
            sponsorBidStatus?:
              | "winning"
              | "not_winning"
              | "winner"
              | "not_winner"
              | "bid_submitted"
              | "no_bid_submitted";
            startPriceCents: number;
            startsAt: number;
            state: "draft" | "scheduled" | "active" | "closed";
          };
          bidHistoryVisible: boolean;
          canBid: boolean;
          events: Array<{
            amountCents: number;
            createdAt: number;
            id: string;
            isAuto: boolean;
            isOwnBid: boolean;
            sponsorLabel: string;
          }>;
          myLastBidCents?: number;
          myMaxBidCents?: number;
          sponsorPropertyStatus: "not_offered" | "bidding" | "none" | "sponsor";
        } | null,
        Name
      >;
      listAuctionsForAuthUser: FunctionReference<
        "query",
        "internal",
        { authUserId: string },
        Array<{
          competitionKey: string;
          competitionName: string;
          competitionSummary: {
            address: string;
            competitorLimit?: number;
            endDate: string;
            eventIds: Array<string>;
            latitude?: number;
            longitude?: number;
            name: string;
            startDate: string;
          };
          competitionSummarySource: "host" | "wca" | "manual";
          currency: string;
          currentPriceCents?: number;
          endsAt: number;
          framework: "first_sealed" | "vickrey" | "ebay_proxy";
          id: string;
          minimumNextBidCents: number;
          settlementAmountCents?: number;
          sponsorBidStatus?:
            | "winning"
            | "not_winning"
            | "winner"
            | "not_winner"
            | "bid_submitted"
            | "no_bid_submitted";
          startPriceCents: number;
          startsAt: number;
          state: "draft" | "scheduled" | "active" | "closed";
        }>,
        Name
      >;
      listSponsorshipsForAuthUser: FunctionReference<
        "query",
        "internal",
        { authUserId: string },
        Array<{
          acquiredVia: "auction_win" | "manual_assignment";
          competitionKey: string;
          competitionName: string;
          competitionSummary: {
            address: string;
            competitorLimit?: number;
            endDate: string;
            eventIds: Array<string>;
            latitude?: number;
            longitude?: number;
            name: string;
            startDate: string;
          };
          competitionSummarySource: "host" | "wca" | "manual";
          lifecycle: "upcoming" | "ongoing" | "completed";
          managementAuctionId?: string;
        }>,
        Name
      >;
      placeBidForAuthUser: FunctionReference<
        "mutation",
        "internal",
        { amountCents: number; auctionId: string; authUserId: string },
        { currentPriceCents: number; extendedEndsAt?: number },
        Name
      >;
      placeOrUpdateProxyMaxBidForAuthUser: FunctionReference<
        "mutation",
        "internal",
        { auctionId: string; authUserId: string; maxAmountCents: number },
        { currentPriceCents: number; extendedEndsAt?: number },
        Name
      >;
      profileForAuthUser: FunctionReference<
        "query",
        "internal",
        { authUserId: string },
        {
          contact?: {
            active: boolean;
            canBid: boolean;
            email: string;
            id: string;
            isPrimary: boolean;
            lastAccessEmailSentAt?: number;
            name: string;
            portalAccess: boolean;
            receivesCc: boolean;
            sponsorId: string;
          };
          permissions: {
            canBid: boolean;
            portalAccess: boolean;
            receivesCc: boolean;
          };
          sponsor: {
            active: boolean;
            avatarUrl?: string;
            email: string;
            id: string;
            lastAccessEmailSentAt?: number;
            name: string;
          };
        } | null,
        Name
      >;
    };
  };
