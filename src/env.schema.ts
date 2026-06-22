import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export interface ClientRuntimeEnv {
  readonly VITE_CONVEX_URL: string | undefined
  readonly VITE_CONVEX_SITE_URL: string | undefined
}

export function createClientEnv(runtimeEnv: ClientRuntimeEnv) {
  return createEnv({
    clientPrefix: "VITE_",
    client: {
      VITE_CONVEX_URL: z.url(),
      VITE_CONVEX_SITE_URL: z.url(),
    },
    runtimeEnvStrict: {
      VITE_CONVEX_URL: runtimeEnv.VITE_CONVEX_URL,
      VITE_CONVEX_SITE_URL: runtimeEnv.VITE_CONVEX_SITE_URL,
    },
    emptyStringAsUndefined: true,
  })
}
