// @vitest-environment node
import { describe, expect, test } from "vitest"
import { buildWizardEnvSpecs } from "../lib/set-convex-env.ts"
import {
  STANDALONE_REQUIRED_ENV_KEYS,
  STANDALONE_REQUIRED_ENV_SETUP,
} from "./standaloneEnvConfig.ts"

describe("standalone env wizard", () => {
  test("covers every required standalone server env key", () => {
    const specKeys = new Set(
      buildWizardEnvSpecs(undefined, STANDALONE_REQUIRED_ENV_SETUP).map(
        (spec) => spec.key
      )
    )
    for (const key of STANDALONE_REQUIRED_ENV_KEYS) {
      expect(specKeys.has(key), key).toBe(true)
    }
  })
})
