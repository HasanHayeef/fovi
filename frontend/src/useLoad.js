import { useCallback, useEffect, useState } from 'react'
import api from './api'

/** Loads one thing. `data` is null until it arrives; `error` is the failed response, if it failed. */
export default function useLoad(url, params) {
  const query = JSON.stringify(params)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    api.get(url, { params: query && JSON.parse(query) })
      .then((r) => { if (current) { setData(r.data); setError(null) } })
      .catch((err) => current && setError(err))
    return () => { current = false }
  }, [url, query, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, setData, error, reload }
}
