import { Center } from '@astryxdesign/core/Center'
import { Spinner } from '@astryxdesign/core/Spinner'
import { VStack } from '@astryxdesign/core/Stack'

/** Centered page column used by every screen. */
export default function Page({ maxWidth = 1200, gap = 4, children }) {
  return (
    <VStack gap={gap} padding={4} width="100%" maxWidth={maxWidth} style={{ marginInline: 'auto' }}>
      {children}
    </VStack>
  )
}

export function Loading({ label = 'Loading…' }) {
  return <Center axis="horizontal" padding={8}><Spinner size="lg" label={label} /></Center>
}
