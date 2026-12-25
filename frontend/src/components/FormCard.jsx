import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { VStack } from '@astryxdesign/core/Layout'
import { Heading, Text } from '@astryxdesign/core/Text'

/** The small centered card used by the password pages. */
export default function FormCard({ title, detail, onSubmit, children }) {
  return (
    <Center axis="horizontal" padding={6}>
      <Card padding={8} width="100%" maxWidth={400}>
        <form onSubmit={onSubmit} noValidate>
          <VStack gap={4}>
            <VStack gap={1} hAlign="center">
              <Heading level={2} accessibilityLevel={1}>{title}</Heading>
              {detail && <Text type="body" color="secondary" justify="center" display="block">{detail}</Text>}
            </VStack>
            {children}
          </VStack>
        </form>
      </Card>
    </Center>
  )
}
