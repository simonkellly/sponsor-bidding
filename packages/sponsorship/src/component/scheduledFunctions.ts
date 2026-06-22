import type { Id } from "./_generated/dataModel"
import type { MutationCtx } from "./_generated/server"

export interface ExpectedScheduledFunction {
  readonly name: string
  readonly scheduledTime: number
  readonly args: object
}

export async function isPendingScheduledFunction(
  ctx: MutationCtx,
  scheduledFunctionId: Id<"_scheduled_functions"> | undefined,
  expected: ExpectedScheduledFunction
): Promise<boolean> {
  if (scheduledFunctionId === undefined) return false
  const scheduled = await ctx.db.system.get(
    "_scheduled_functions",
    scheduledFunctionId
  )
  return (
    scheduled?.state.kind === "pending" &&
    scheduled.name === expected.name &&
    scheduled.scheduledTime === expected.scheduledTime &&
    JSON.stringify(scheduled.args) === JSON.stringify([expected.args])
  )
}
