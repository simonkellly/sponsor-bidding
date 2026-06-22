import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export interface PortalClientRuntimeEnv {
  readonly VITE_CONVEX_URL: string | undefined
  readonly VITE_CONVEX_SITE_URL: string | undefined
}

export function createPortalClientEnv(runtimeEnv: PortalClientRuntimeEnv) {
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

export interface StandaloneAdminClientRuntimeEnv {
  readonly VITE_CONVEX_URL: string | undefined
}

export function createStandaloneAdminClientEnv(
  runtimeEnv: StandaloneAdminClientRuntimeEnv
) {
  return createEnv({
    clientPrefix: "VITE_",
    client: {
      VITE_CONVEX_URL: z.url(),
    },
    runtimeEnvStrict: {
      VITE_CONVEX_URL: runtimeEnv.VITE_CONVEX_URL,
    },
    emptyStringAsUndefined: true,
  })
}
