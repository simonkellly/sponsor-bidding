/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admins from "../admins.js";
import type * as auth from "../auth.js";
import type * as competitions from "../competitions.js";
import type * as crons from "../crons.js";
import type * as emailDispatch from "../emailDispatch.js";
import type * as http from "../http.js";
import type * as maintenance from "../maintenance.js";
import type * as sponsorship_admin from "../sponsorship/admin.js";
import type * as sponsorship_auth from "../sponsorship/auth.js";
import type * as sponsorship_competitions from "../sponsorship/competitions.js";
import type * as sponsorship_portal from "../sponsorship/portal.js";
import type * as wca from "../wca.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admins: typeof admins;
  auth: typeof auth;
  competitions: typeof competitions;
  crons: typeof crons;
  emailDispatch: typeof emailDispatch;
  http: typeof http;
  maintenance: typeof maintenance;
  "sponsorship/admin": typeof sponsorship_admin;
  "sponsorship/auth": typeof sponsorship_auth;
  "sponsorship/competitions": typeof sponsorship_competitions;
  "sponsorship/portal": typeof sponsorship_portal;
  wca: typeof wca;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  sponsorship: import("@si/sponsorship/_generated/component.js").ComponentApi<"sponsorship">;
  sponsorAuth: import("../sponsorAuth/_generated/component.js").ComponentApi<"sponsorAuth">;
};
