import { useEffect, useState } from 'react'
import api from './api'

/** A long list, loaded one page at a time. `items` is null until the first page arrives. */
export default function usePages(url, params, size) {
  const query = JSON.stringify(params)
  const [items, setItems] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    api.get(url, { params: JSON.parse(query) })
      .then((r) => { if (current) { setItems(r.data); setHasMore(r.data.length === size); setFailed(false) } })
      .catch(() => current && setFailed(true))
    return () => { current = false }
  }, [url, query, size, attempt])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const { data } = await api.get(url, { params: { ...JSON.parse(query), offset: items.length } })
      // Something new may have pushed the list along in the meantime
      setItems((all) => [...all, ...data.filter((x) => !all.some((y) => y.id === x.id))])
      setHasMore(data.length === size)
    } catch { setFailed(true) }
    setLoadingMore(false)
  }

  return { items, setItems, hasMore, loadMore, loadingMore, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1) } }
}
