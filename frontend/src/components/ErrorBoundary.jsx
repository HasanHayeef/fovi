import { Component } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'

/** Shows a way out instead of a blank page when something breaks, or when a new version replaced the old files. */
export default class ErrorBoundary extends Component {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return <EmptyState headingLevel={1} title="Something went wrong" description="Reloading usually fixes it." actions={<Button label="Reload" variant="primary" onClick={() => window.location.reload()} />} />
  }
}
