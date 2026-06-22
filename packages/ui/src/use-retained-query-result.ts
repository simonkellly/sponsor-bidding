import { useState } from "react"

/**
 * The result of a Convex query that retains its previously-loaded value while a
 * new value (e.g. after an argument change) is in flight, so consumers can show
 * a refreshing state instead of flashing back to a loading skeleton.
 */
export type RetainedQueryResult<T> =
  | {
      data: undefined
      isLoading: true
      isRefreshing: false
    }
  | {
      data: T
      isLoading: false
      isRefreshing: boolean
    }

/**
 * Keep the last non-`undefined` query result around so a re-fetch (or a keyed
 * argument change) surfaces as `isRefreshing` rather than `isLoading`. Pass a
 * `key` that changes whenever the underlying query arguments change to discard
 * stale retained data.
 */
export function useRetainedQueryResult<T>(
  result: T | undefined,
  key = "__default__"
): RetainedQueryResult<T> {
  const [retained, setRetained] = useState<{
    key: string
    value: T | undefined
  }>({ key, value: undefined })

  if (!Object.is(retained.key, key)) {
    setRetained({ key, value: undefined })
  } else if (result !== undefined && result !== retained.value) {
    setRetained({ key, value: result })
  }

  const data = result ?? retained.value
  if (data === undefined) {
    return {
      data: undefined,
      isLoading: true,
      isRefreshing: false,
    }
  }

  return {
    data,
    isLoading: false,
    isRefreshing: result === undefined,
  }
}
