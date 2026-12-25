import { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useToast } from '@astryxdesign/core/Toast'
import api, { errorText, todayIso } from '../api'
import LoadError from './LoadError'
import { Loading } from './Page'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LEGEND = [
  ['Available', { background: 'var(--color-background-card)', boxShadow: 'inset 0 0 0 1px var(--color-border-emphasized)' }],
  ['Unavailable', { background: 'linear-gradient(var(--color-text-secondary) 0 0) center / 100% 1px no-repeat' }],
  ['Booked', { background: 'var(--color-text-primary)' }],
]
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const spoken = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('default', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * Month calendar for a creator. Astryx's own Calendar can't show a status per day,
 * so the days are Astryx buttons in the theme's day-available/-unavailable/-booked variants.
 * - editable: clicking a day toggles it available/unavailable (creator's own studio)
 * - onPick: clicking an available day selects it (audience booking)
 */
export default function Calendar({ creatorId, editable = false, onPick, selected, refreshKey = 0 }) {
  const toast = useToast()
  const [cursor, setCursor] = useState(() => { const d = selected ? new Date(`${selected}T00:00`) : new Date(); d.setDate(1); return d })
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    api.get(`/creators/${creatorId}/calendar/`, { params: { month: monthKey(cursor) } })
      .then((r) => { if (current) { setData({ month: monthKey(cursor), days: r.data.days }); setFailed(false) } })
      .catch(() => current && setFailed(true))
    return () => { current = false }
  }, [creatorId, cursor, reload, refreshKey])

  const shift = (n) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))
  const today = todayIso()

  const click = async (day) => {
    if (!editable) return onPick(day.date)
    if (busy) return
    setBusy(true)
    try {
      await api.post('/availability/', { dates: [day.date], is_available: day.status !== 'available' })
      setReload((x) => x + 1)
    } catch (err) { toast({ type: 'error', body: errorText(err) }) }
    setBusy(false)
  }

  if (failed) return <LoadError isCompact onRetry={() => { setFailed(false); setReload((x) => x + 1) }} />
  if (!data) return <Loading label="Loading calendar…" />
  const [year, month] = data.month.split('-').map(Number)
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7

  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center">
        <IconButton label="Previous month" variant="ghost" icon={<Icon icon="chevronLeft" color="inherit" />} onClick={() => shift(-1)} />
        <Text type="large" weight="normal" aria-live="polite" className="serif">{new Date(year, month - 1, 1).toLocaleString('default', { month: 'long', year: 'numeric' })}</Text>
        <IconButton label="Next month" variant="ghost" icon={<Icon icon="chevronRight" color="inherit" />} onClick={() => shift(1)} />
      </HStack>
      <Grid columns={7} gap={1}>
        {WEEKDAYS.map((w) => <Text key={w} type="supporting" color="secondary" justify="center" display="block">{w}</Text>)}
        {data.days.map((day, i) => {
          const past = day.date < today
          const clickable = !past && (editable ? day.status !== 'booked' : !!onPick && day.status === 'available')
          return (
            <Button
              key={day.date}
              variant={selected === day.date ? 'primary' : `day-${day.status}`}
              size="lg" width="100%"
              label={`${spoken(day.date)}, ${day.status}${selected === day.date ? ', selected' : ''}`}
              isDisabled={!clickable}
              onClick={() => click(day)}
              style={{
                gridColumnStart: i === 0 ? firstWeekday + 1 : undefined,
                minWidth: 0, paddingInline: 0, borderRadius: 'var(--radius-element)',
                opacity: past ? 0.4 : 1,
                textDecoration: day.status === 'unavailable' ? 'line-through' : undefined,
                outline: editable && day.overridden ? '1px dashed var(--color-text-secondary)' : undefined, outlineOffset: -4,
              }}
            >
              {Number(day.date.slice(8))}
            </Button>
          )
        })}
      </Grid>
      <HStack gap={4} wrap="wrap">
        {LEGEND.map(([label, swatch]) => (
          <HStack key={label} gap={2} vAlign="center"><span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 2, ...swatch }} /><Text type="supporting" color="secondary">{label}</Text></HStack>
        ))}
      </HStack>
      {editable && <Text type="supporting" color="secondary">Tap any future date to flip it between available and unavailable. Dashed dates are ones you changed.</Text>}
    </VStack>
  )
}
