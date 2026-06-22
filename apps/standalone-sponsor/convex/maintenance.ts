import { v } from "convex/values"
import { components } from "./_generated/api"
import { internalMutation } from "./_generated/server"

export const repairSponsorshipSchedules = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ctx.runMutation(components.sponsorship.lifecycle.repairSchedules, {})
    return null
  },
})
