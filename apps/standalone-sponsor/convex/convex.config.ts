import { defineApp } from "convex/server"
import { v } from "convex/values"
import sponsorship from "@si/sponsorship/convex.config.js"
import sponsorAuth from "./sponsorAuth/convex.config"

const app = defineApp({
  env: {
    AUTH_WCA_ID: v.string(),
    AUTH_WCA_SECRET: v.string(),
    BOOTSTRAP_WCA_USER_ID: v.string(),
    ORGANISATION_NAME: v.string(),
    RESEND_API_KEY: v.string(),
    SERVICE_WCA_ACCESS_TOKEN: v.optional(v.string()),
    SERVICE_WCA_ID: v.string(),
    SERVICE_WCA_REFRESH_TOKEN: v.string(),
    SERVICE_WCA_SECRET: v.string(),
    SITE_URL: v.string(),
    SPONSOR_BETTER_AUTH_SECRET: v.string(),
    SPONSOR_EMAIL_FROM: v.string(),
    SPONSOR_FINANCE_EMAILS: v.string(),
    SPONSOR_SITE_URL: v.string(),
    SPONSOR_SUPPORT_EMAIL: v.string(),
    WCA_BASE_URL: v.optional(v.string()),
  },
})
app.use(sponsorship)
app.use(sponsorAuth)
export default app
