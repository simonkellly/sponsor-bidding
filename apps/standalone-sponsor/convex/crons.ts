import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()
crons.interval(
  "dispatch sponsorship email outbox",
  { minutes: 1 },
  internal.emailDispatch.run,
  {}
)
crons.interval(
  "repair sponsorship schedules",
  { minutes: 15 },
  internal.maintenance.repairSponsorshipSchedules,
  {}
)
export default crons
