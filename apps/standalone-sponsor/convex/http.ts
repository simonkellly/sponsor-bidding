import { httpRouter } from "convex/server"
import { auth } from "./auth"
import { sponsorAuthComponent, sponsorAuthOptions } from "./sponsorAuth/server"
import { betterAuth } from "better-auth"
import { env } from "./_generated/server"

const http = httpRouter()
auth.addHttpRoutes(http)
// oxlint-disable-next-line typescript/no-restricted-types -- Convex omits typed env values during module analysis.
function runtimeString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined
}
const sponsorSiteUrl = runtimeString(env.SPONSOR_SITE_URL)
sponsorAuthComponent.registerRoutes(
  http,
  (ctx) => betterAuth(sponsorAuthOptions(ctx)),
  {
    cors: {
      allowedOrigins: [
        sponsorSiteUrl === undefined || sponsorSiteUrl.length === 0
          ? "http://localhost:5174"
          : sponsorSiteUrl,
      ],
    },
  }
)
export default http
