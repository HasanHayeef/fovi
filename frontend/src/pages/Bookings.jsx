import { Card } from '@astryxdesign/core/Card'
import { VStack } from '@astryxdesign/core/Stack'
import { Heading } from '@astryxdesign/core/Text'
import { useAuth } from '../AuthContext'
import BookingList from '../components/BookingList'
import Page from '../components/Page'

function Panel({ title, as }) {
  return (
    <Card>
      <VStack gap={4}>
        <Heading level={3} accessibilityLevel={2}>{title}</Heading>
        <BookingList as={as} />
      </VStack>
    </Card>
  )
}

export default function Bookings() {
  const { isCreator } = useAuth()
  return (
    <Page maxWidth={760}>
      <Heading level={1}>Bookings</Heading>
      {isCreator && <Panel title="Requests from clients" as="creator" />}
      <Panel title="Creators I booked" as="client" />
    </Page>
  )
}
