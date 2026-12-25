import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'

export default function LoadError({ onRetry, ...rest }) {
  return <EmptyState title="That didn't load" description="The site may be busy. Give it a moment." actions={<Button label="Try again" onClick={onRetry} />} {...rest} />
}
