import { useState } from 'react'
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { useToast } from '@astryxdesign/core/Toast'
import api, { errorText } from '../api'
import { useAuth } from '../AuthContext'
import BookingList from '../components/BookingList'
import Calendar from '../components/Calendar'
import LoadError from '../components/LoadError'
import NewPost from '../components/NewPost'
import PackageManager from '../components/PackageManager'
import Page, { Loading } from '../components/Page'
import ProfileEditor from '../components/ProfileEditor'
import useLoad from '../useLoad'

function Panel({ title, children }) {
  return (
    <Card>
      <VStack gap={4}>
        <Heading level={3} accessibilityLevel={2}>{title}</Heading>
        {children}
      </VStack>
    </Card>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const toast = useToast()
  const dialog = useImperativeAlertDialog()
  const { data: profile, setData: setProfile, error, reload } = useLoad('/creators/me/')
  const [calKey, setCalKey] = useState(0)

  const setDefault = (value) => {
    if (value === profile.default_availability) return
    dialog.show({
      title: `Make every day ${value}?`,
      description: 'This resets the dates you changed one by one.',
      actionLabel: `Make ${value}`,
      actionVariant: 'primary',
      onAction: async () => {
        dialog.hide()
        try {
          await api.post('/availability/default/', { default_availability: value })
          setProfile((p) => ({ ...p, default_availability: value }))
          setCalKey((k) => k + 1)
        } catch (err) { toast({ type: 'error', body: errorText(err) }) }
      },
    })
  }

  if (error) return <Page><LoadError headingLevel={1} onRetry={reload} /></Page>
  if (!profile) return <Loading label="Loading studio…" />

  return (
    <Page>
      {dialog.element}
      <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
        <VStack>
          <Heading level={1}>My studio</Heading>
          <Text color="secondary">Manage your profile, packages, calendar and bookings.</Text>
        </VStack>
        <Button label="View public profile" href={`/creators/${user.creator_id}`} />
      </HStack>

      <Grid columns={{ minWidth: 340, max: 2 }} gap={4} align="start">
        <VStack gap={4}>
          <Panel title="Share your work"><NewPost onCreated={() => toast({ body: "Posted! It's live on the feed and your profile." })} /></Panel>
          <Panel title="Booking requests"><BookingList as="creator" onChange={() => setCalKey((k) => k + 1)} /></Panel>
          <Panel title="Packages & pricing"><PackageManager /></Panel>
        </VStack>
        <VStack gap={4}>
          <Panel title="Availability">
            <VStack gap={2}>
              <Text type="label">By default, every day is</Text>
              <SegmentedControl label="Default availability" layout="fill" value={profile.default_availability} onChange={setDefault}>
                <SegmentedControlItem value="available" label="Available" />
                <SegmentedControlItem value="unavailable" label="Unavailable" />
              </SegmentedControl>
            </VStack>
            <Calendar creatorId={profile.id} editable refreshKey={calKey} />
          </Panel>
          <Panel title="Profile"><ProfileEditor profile={profile} onSaved={setProfile} /></Panel>
        </VStack>
      </Grid>
    </Page>
  )
}
