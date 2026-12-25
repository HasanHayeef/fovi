import { Drawer, Loupe, Riffle } from '@lucasmarkes/hairline/react'

const FIGURES = { prints: [Riffle, 'A tray of prints. Move across it to pull one up.'], search: [Loupe, 'A loupe on an empty contact sheet.'], empty: [Drawer, 'A plan chest with empty drawers.'] }

/** A Hairline line figure that answers the pointer. */
export default function FigureDrawing({ name, theme = 'light' }) {
  const [Drawing, label] = FIGURES[name]
  return <Drawing className="figure" theme={theme} aria-label={label} />
}
