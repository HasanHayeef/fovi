import { lazy, Suspense } from 'react'

// Hairline ships every figure in one file, so it loads after the page
const FigureDrawing = lazy(() => import('./FigureDrawing'))

export default function Figure(props) {
  return <div style={{ width: '100%', aspectRatio: '5 / 4' }}><Suspense fallback={null}><FigureDrawing {...props} /></Suspense></div>
}
