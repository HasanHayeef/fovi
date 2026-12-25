import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { ChatComposer, ChatLayout, ChatMessage, ChatMessageBubble, ChatMessageList, ChatMessageMetadata } from '@astryxdesign/core/Chat'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { Timestamp } from '@astryxdesign/core/Timestamp'
import { useToast } from '@astryxdesign/core/Toast'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import api, { displayName, errorText } from '../api'
import { useAuth } from '../AuthContext'
import Avatar from '../components/Avatar'
import Figure from '../components/Figure'
import LoadError from '../components/LoadError'
import Page, { Loading } from '../components/Page'
import useLoad from '../useLoad'

function Conversation({ partnerId, onBack, onSent }) {
  const { user } = useAuth()
  const toast = useToast()
  const { data: partner, error, reload } = useLoad(`/users/${partnerId}/`)
  const [thread, setThread] = useState(null)
  const [text, setText] = useState('')

  useEffect(() => {
    let current = true
    // Refreshes every few seconds, but not in a tab nobody is looking at. A missed one is made up by the next.
    const load = () => api.get('/messages/', { params: { with: partnerId } }).then((r) => current && setThread(r.data)).catch(() => {})
    load()
    const t = setInterval(() => document.hidden || load(), 5000)
    return () => { current = false; clearInterval(t) }
  }, [partnerId])

  const send = async (value) => {
    const body = value.trim()
    if (!body) return
    setText('')
    try {
      const r = await api.post('/messages/', { recipient: Number(partnerId), text: body })
      // The 5s refresh may have picked the message up already
      setThread((all) => (all?.some((m) => m.id === r.data.id) ? all : [...(all || []), r.data]))
      onSent()
    } catch (err) {
      setText(value)
      toast({ type: 'error', body: errorText(err) })
    }
  }

  if (error) {
    return (
      <Center axis="both" height="100%">
        {error.response?.status === 404
          ? <EmptyState headingLevel={onBack ? 1 : 2} title="You can't message this person" description="You can message creators, and people who booked or messaged you." actions={<Button label="Find creators" href="/explore" />} />
          : <LoadError headingLevel={onBack ? 1 : 2} onRetry={reload} />}
      </Center>
    )
  }
  return (
    <VStack height="100%">
      <HStack gap={2} padding={3} vAlign="center">
        {onBack && <IconButton label="All conversations" variant="ghost" icon={<Icon icon="chevronLeft" color="inherit" />} onClick={onBack} />}
        {partner && <><Avatar user={partner} size={36} /><Heading level={4} accessibilityLevel={onBack ? 1 : 2}>{displayName(partner)}</Heading></>}
      </HStack>
      <Divider />
      <StackItem size="fill" style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <ChatLayout
          density="compact"
          composer={<ChatComposer value={text} onChange={setText} onSubmit={send} placeholder="Write a message…" density="compact" />}
          emptyState={thread ? <EmptyState headingLevel={3} title="Say hello" description="Ask about dates, prices or packages." /> : <Loading />}
        >
          {thread?.length > 0 && (
            <ChatMessageList density="compact">
              {thread.map((m) => {
                const mine = m.sender.id === user.id
                return (
                  <ChatMessage key={m.id} sender={mine ? 'user' : 'assistant'} name={<VisuallyHidden>{mine ? 'You' : displayName(m.sender)}</VisuallyHidden>}>
                    <ChatMessageBubble metadata={<ChatMessageMetadata timestamp={<Timestamp value={m.created_at} format="time" />} />}>
                      <Text color="inherit" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</Text>
                    </ChatMessageBubble>
                  </ChatMessage>
                )
              })}
            </ChatMessageList>
          )}
        </ChatLayout>
      </StackItem>
    </VStack>
  )
}

export default function Messages() {
  const [params, setParams] = useSearchParams()
  const activeId = params.get('to')
  const { data: convos, error, reload: loadConvos } = useLoad('/messages/conversations/')
  const isWide = useMediaQuery('(min-width: 820px)')

  useEffect(() => { if (activeId) loadConvos() }, [loadConvos, activeId])

  return (
    <Page>
      <HStack gap={4} style={{ height: 'calc(100dvh - 100px)', minHeight: 360 }}>
        {(isWide || !activeId) && (
          <Card width={isWide ? 320 : '100%'} height="100%" style={{ overflow: 'hidden auto', flexShrink: 0 }}>
            <VStack gap={3}>
              <Heading level={3} accessibilityLevel={1}>Messages</Heading>
              {error && !convos && <LoadError isCompact headingLevel={2} onRetry={loadConvos} />}
              {!convos && !error && <Loading />}
              {convos?.length === 0 && <EmptyState isCompact headingLevel={2} title="No conversations yet" description="Open a creator's profile and hit Message." />}
              {convos?.length > 0 && (
                <List edge="outset">
                  {convos.map((c) => (
                    <ListItem
                      key={c.user.id} label={displayName(c.user)} description={c.last_message}
                      startContent={<Avatar user={c.user} size={40} />}
                      endContent={c.unread > 0 ? <Badge variant="orange" label={`${c.unread} new`} /> : undefined}
                      isSelected={String(c.user.id) === activeId} onClick={() => setParams({ to: c.user.id })}
                    />
                  ))}
                </List>
              )}
            </VStack>
          </Card>
        )}
        {(isWide || activeId) && (
          <StackItem size="fill" style={{ minWidth: 0 }}>
            <Card padding={0} height="100%" style={{ overflow: 'hidden' }}>
              {activeId
                ? <Conversation key={activeId} partnerId={activeId} onSent={loadConvos} onBack={isWide ? undefined : () => setParams({})} />
                : <Center axis="both" height="100%"><EmptyState icon={<div style={{ width: 240 }}><Figure name="empty" /></div>} headingLevel={2} title="Pick a conversation" /></Center>}
            </Card>
          </StackItem>
        )}
      </HStack>
    </Page>
  )
}
