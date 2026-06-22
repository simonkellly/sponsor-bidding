/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin_auctions from "../admin/auctions.js";
import type * as admin_competitions from "../admin/competitions.js";
import type * as admin_contacts from "../admin/contacts.js";
import type * as admin_shared from "../admin/shared.js";
import type * as admin_sponsors from "../admin/sponsors.js";
import type * as auctionPersistence from "../auctionPersistence.js";
import type * as bidState from "../bidState.js";
import type * as emailOutbox from "../emailOutbox.js";
import type * as lifecycle from "../lifecycle.js";
import type * as portal from "../portal.js";
import type * as reminders from "../reminders.js";
import type * as testSupport from "../testSupport.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import { anyApi, componentsGeneric } from "convex/server";

const fullApi: ApiFromModules<{
  "admin/auctions": typeof admin_auctions;
  "admin/competitions": typeof admin_competitions;
  "admin/contacts": typeof admin_contacts;
  "admin/shared": typeof admin_shared;
  "admin/sponsors": typeof admin_sponsors;
  auctionPersistence: typeof auctionPersistence;
  bidState: typeof bidState;
  emailOutbox: typeof emailOutbox;
  lifecycle: typeof lifecycle;
  portal: typeof portal;
  reminders: typeof reminders;
  testSupport: typeof testSupport;
  validators: typeof validators;
}> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
> = anyApi as any;

export const components = componentsGeneric() as unknown as {};
