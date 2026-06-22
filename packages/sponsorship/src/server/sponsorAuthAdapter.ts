import type {
  FunctionReference,
  GenericDataModel,
  GenericMutationCtx,
  GenericQueryCtx,
} from "convex/server"
import { ConvexError } from "convex/values"

/**
 * Minimal view of the Better Auth component adapter the sponsor portal needs.
 * Typed at the same boundary-safety level as the adapter's own generated args
 * (which are `any`-shaped for `data`/`where`); call sites coerce the results.
 */
export interface SponsorAuthAdapter {
  findOne: FunctionReference<"query", "internal">
  create: FunctionReference<"mutation", "internal">
  deleteMany: FunctionReference<"mutation", "internal">
  updateOne: FunctionReference<"mutation", "internal">
}

type ReadCtx<DM extends GenericDataModel> =
  | GenericQueryCtx<DM>
  | GenericMutationCtx<DM>

/** Resolve the Better Auth user id for an active sponsor session token. */
export async function authUserIdForSession<DM extends GenericDataModel>(
  ctx: ReadCtx<DM>,
  adapter: SponsorAuthAdapter,
  token: string
): Promise<string> {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
  const raw: object | null = await ctx.runQuery(adapter.findOne, {
    model: "session",
    where: [
      { field: "token", value: token },
      { field: "expiresAt", operator: "gt", value: Date.now() },
    ],
  })
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("userId" in raw) ||
    typeof raw.userId !== "string"
  ) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "Sponsor session expired. Please sign in again.",
    })
  }
  return raw.userId
}

/** Find or create the Better Auth user record backing a sponsor or contact. */
export async function ensureSponsorAuthUser<DM extends GenericDataModel>(
  ctx: GenericMutationCtx<DM>,
  adapter: SponsorAuthAdapter,
  input: { email: string; name: string }
): Promise<string> {
  const email = input.email.trim().toLowerCase()
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
  const existing: object | null = await ctx.runQuery(adapter.findOne, {
    model: "user",
    where: [{ field: "email", value: email }],
  })
  if (
    typeof existing === "object" &&
    existing !== null &&
    "_id" in existing &&
    typeof existing._id === "string"
  )
    return existing._id
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Better Auth adapter boundary.
  const created: object | null = await ctx.runMutation(adapter.create, {
    input: {
      model: "user",
      data: {
        email,
        name: input.name,
        emailVerified: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    },
  })
  if (
    typeof created !== "object" ||
    created === null ||
    !("_id" in created) ||
    typeof created._id !== "string"
  )
    throw new Error("Failed to create sponsor auth user.")
  return created._id
}

/** Keep the Better Auth profile aligned with its canonical sponsor contact. */
export async function syncSponsorAuthUserProfile<DM extends GenericDataModel>(
  ctx: GenericMutationCtx<DM>,
  adapter: SponsorAuthAdapter,
  input: {
    authUserId: string
    name: string
    email: string
    avatarUrl?: string
  }
): Promise<void> {
  await ctx.runMutation(adapter.updateOne, {
    input: {
      model: "user",
      where: [{ field: "_id", value: input.authUserId }],
      update: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        image: input.avatarUrl ?? null,
        updatedAt: Date.now(),
      },
    },
  })
}

/** Revoke every active session for a sponsor auth user (e.g. on access reset). */
export async function revokeSponsorAuthSessions<DM extends GenericDataModel>(
  ctx: GenericMutationCtx<DM>,
  adapter: SponsorAuthAdapter,
  authUserId: string
): Promise<void> {
  await ctx.runMutation(adapter.deleteMany, {
    input: {
      model: "session",
      where: [{ field: "userId", value: authUserId }],
    },
    paginationOpts: { cursor: null, numItems: 1000 },
  })
}
