import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import LoadError from './LoadError'

/** What goes under a list from usePages: a way to see more, or to try again. */
export default function PageEnd({ list }) {
  if (list.failed) return <Card><LoadError onRetry={list.retry} /></Card>
  if (list.hasMore) return <Center axis="horizontal"><Button label="Show more" onClick={list.loadMore} isLoading={list.loadingMore} /></Center>
  return null
}
