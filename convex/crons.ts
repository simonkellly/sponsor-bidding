import { internal } from "@/convex/_generated/api"
import { cronJobs } from "convex/server"

const crons = cronJobs()

crons.cron(
  "notification due scan hourly",
  "0 * * * *",
  internal.notifications.due.runDueScan,
  {}
)

crons.interval(
  "shared sponsorship component email outbox",
  { minutes: 1 },
  internal.sponsorship.emailDispatch.run,
  {}
)

crons.interval(
  "repair shared sponsorship schedules",
  { minutes: 15 },
  internal.sponsorship.emailDispatch.repairSchedules,
  {}
)

crons.cron(
  "project workflow daily scan 08:15 UTC",
  "15 8 * * *",
  internal.projectWorkflows.mutations.queueDailyRuns,
  {}
)

export default crons
