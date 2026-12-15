import { useCallback, useEffect, useState } from 'react'

// A result belongs to one dependency set and retry. Never show a previous
// city's/place's data while the next request is still loading.
export function useApi(load, deps = [], timeoutMs) {
  const [result, setResult] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const current = result?.reloadKey === reloadKey && result.deps.length === deps.length
    && result.deps.every((value, index) => Object.is(value, deps[index]))

  useEffect(() => {
    const controller = new AbortController()
    const timer = timeoutMs && setTimeout(() => {
      controller.abort()
      const error = new Error('Loading took too long. Check your connection and try again.')
      setResult({ data: null, error, deps, reloadKey })
    }, timeoutMs)
    async function fetchData() {
      try {
        const data = await load({ signal: controller.signal })
        if (!controller.signal.aborted) setResult({ data, error: null, deps, reloadKey })
      } catch (error) {
        if (error.name !== 'AbortError' && !controller.signal.aborted) {
          setResult({ data: null, error, deps, reloadKey })
        }
      } finally {
        clearTimeout(timer)
      }
    }
    fetchData()
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [...deps, reloadKey, timeoutMs]) // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => setReloadKey((key) => key + 1), [])
  const setData = useCallback((value) => {
    setResult((previous) => previous
      ? { ...previous, data: typeof value === 'function' ? value(previous.data) : value }
      : previous)
  }, [])
  return { data: current ? result.data : null, error: current ? result.error : null, loading: !current, retry, setData }
}
