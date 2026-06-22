import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials"
import { convexAuth } from "@convex-dev/auth/server"
import { internal } from "./_generated/api"
import { exchangeWcaCode } from "./wca"

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    ConvexCredentials({
      id: "wca",
      authorize: async (credentials, ctx) => {
        if (typeof credentials.code !== "string") return null
        const profile = await exchangeWcaCode(credentials.code)
        if (profile === null) return null
        return await ctx.runMutation(internal.admins.signInWithWca, profile)
      },
    }),
  ],
})
