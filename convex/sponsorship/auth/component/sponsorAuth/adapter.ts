import type { GenericCtx } from "@convex-dev/better-auth/utils"
import type { DataModel } from "@/convex/_generated/dataModel"
import schema from "@si/sponsorship/auth/schema"
import {
  createSponsorAuthAdapterApi,
  createSponsorAuthOptions,
  SPONSOR_AUTH_ANALYSIS_CONFIG,
} from "@si/sponsorship/server/sponsor-auth"
import { sponsorAuthComponent } from "../../server"

function noopDeliverOtp() {
  return Promise.resolve()
}

function sponsorAuthAnalysisOptions(ctx: GenericCtx<DataModel>) {
  return createSponsorAuthOptions({
    ctx,
    config: SPONSOR_AUTH_ANALYSIS_CONFIG,
    database: sponsorAuthComponent.adapter(ctx),
    deliverOtp: noopDeliverOtp,
  })
}

export const {
  create,
  findOne,
  findMany,
  updateOne,
  updateMany,
  deleteOne,
  deleteMany,
} = createSponsorAuthAdapterApi(schema, sponsorAuthAnalysisOptions)
