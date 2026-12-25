import { Fragment } from 'react'
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Link } from '@astryxdesign/core/Link'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useToast } from '@astryxdesign/core/Toast'
import { Token } from '@astryxdesign/core/Token'
import api, { displayName, errorText, money, todayIso } from '../api'
import useLoad from '../useLoad'
import LoadError from './LoadError'
import { Loading } from './Page'

const STATUS = {
  pending: ['Pending', 'yellow'],
  accepted: ['Accepted', 'green'],
  declined: ['Declined', 'red'],
  cancelled: ['Cancelled', 'gray'],
}

function Booking({ booking: b, as, onStatus, onCancel }) {
  const [label, color] = STATUS[b.status]
  const day = new Date(`${b.date}T00:00`)
  return (
    <HStack gap={3} vAlign="start">
      <Card variant="muted" padding={2} width={56}>
        <VStack hAlign="center">
          <Text type="supporting" color="accent">{day.toLocaleString('default', { month: 'short' })}</Text>
          <Text type="large" weight="bold" color="accent">{day.getDate()}</Text>
        </VStack>
      </Card>
      <StackItem size="fill" style={{ minWidth: 0 }}>
        <VStack gap={2}>
          <HStack gap={2} hAlign="between" vAlign="start">
            <VStack>
              {as === 'creator'
                ? <Text weight="bold">{displayName(b.client)}</Text>
                : <Link href={`/creators/${b.creator}`} color="primary" weight="bold">{b.creator_name}</Link>}
              <Text type="supporting" color="secondary">{b.package_detail ? `${b.package_detail.name} · ${money(b.package_detail.price)}` : 'Custom package'}</Text>
            </VStack>
            <Token label={label} color={color} size="sm" />
          </HStack>
          {b.note && <Text>“{b.note}”</Text>}
          <HStack gap={2} wrap="wrap">
            {as === 'creator' && b.status === 'pending' && (
              <>
                <Button size="sm" variant="primary" label="Accept" clickAction={() => onStatus(b, 'accepted')} />
                <Button size="sm" label="Decline" clickAction={() => onStatus(b, 'declined')} />
              </>
            )}
            {(b.status === 'accepted' || (as === 'client' && b.status === 'pending')) && b.date >= todayIso() && <Button size="sm" label="Cancel booking" onClick={() => onCancel(b)} />}
            <Button size="sm" label="Message" href={`/messages?to=${as === 'creator' ? b.client.id : b.creator_user_id}`} />
          </HStack>
        </VStack>
      </StackItem>
    </HStack>
  )
}

/** Bookings as seen by the creator (requests to answer) or by the client who made them. */
export default function BookingList({ as, onChange }) {
  const toast = useToast()
  const dialog = useImperativeAlertDialog()
  const { data: items, setData: setItems, error, reload } = useLoad('/bookings/', { as })

  const setStatus = async (b, status) => {
    try {
      const r = await api.post(`/bookings/${b.id}/status/`, { status })
      setItems((all) => all.map((x) => (x.id === b.id ? r.data : x)))
      onChange?.()
    } catch (err) { toast({ type: 'error', body: errorText(err) }) }
  }

  // Cancelling can't be undone, so check first
  const cancel = (b) => dialog.show({
    title: 'Cancel this booking?',
    description: `${as === 'creator' ? displayName(b.client) : b.creator_name} will see it as cancelled. This can't be undone.`,
    actionLabel: 'Cancel booking',
    cancelLabel: 'Keep it',
    onAction: () => { dialog.hide(); setStatus(b, 'cancelled') },
  })

  if (error) return <LoadError isCompact onRetry={reload} />
  if (!items) return <Loading />
  if (!items.length) {
    return <EmptyState isCompact title="Nothing here yet" description={as === 'creator' ? 'Requests from clients will show up here.' : 'Creators you book will show up here.'} />
  }
  return (
    <VStack gap={4}>
      {dialog.element}
      {items.map((b, i) => <Fragment key={b.id}>{i > 0 && <Divider />}<Booking booking={b} as={as} onStatus={setStatus} onCancel={cancel} /></Fragment>)}
    </VStack>
  )
}
