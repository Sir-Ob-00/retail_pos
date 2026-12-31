import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { extractErrorMessage } from '../api/httpClient'
import type { CursorPage } from '../api/apiHelpers'

export interface AllPagesState<T> {
  items: T[]
  loading: boolean
  error: string | null
  /** True when the page cap was hit and more records exist on the server. */
  truncated: boolean
  reload: () => void
  setItems: Dispatch<SetStateAction<T[]>>
}

/**
 * Loads every page of a cursor-paginated list (up to `maxPages` × 100 rows) so a
 * screen can keep client-side sorting, KPI totals and table paging. Re-runs when
 * `key` changes (put server-side filters in it). `fetchPage` is read on each run.
 */
export function useAllPages<T>(
  key: string | null,
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<CursorPage<T>>,
  fallbackError: string,
  maxPages = 10,
): AllPagesState<T> {
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(Boolean(key))
  const [error, setError] = useState<string | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    void (async () => {
      if (!key) {
        setItems([])
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        const all: T[] = []
        let cursor: string | null = null
        let more = false
        for (let page = 0; page < maxPages; page++) {
          const res = await fetchPage(cursor, controller.signal)
          all.push(...res.items)
          more = res.hasMore && Boolean(res.nextCursor)
          if (!more) break
          cursor = res.nextCursor
        }
        if (cancelled) return
        setItems(all)
        setTruncated(more)
      } catch (cause) {
        if (cancelled || controller.signal.aborted) return
        setError(extractErrorMessage(cause, fallbackError))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
    // fetchPage is intentionally excluded: callers encode its inputs in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick, maxPages, fallbackError])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { items, loading, error, truncated, reload, setItems }
}

/** Returns `value` after it has stopped changing for `delay` ms. */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}
