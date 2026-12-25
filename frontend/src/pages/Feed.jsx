import { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Heading, Text } from '@astryxdesign/core/Text'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Users } from 'lucide-react'
import api, { CATEGORIES, displayName } from '../api'
import { useAuth } from '../AuthContext'
import Avatar from '../components/Avatar'
import AvatarUpload from '../components/AvatarUpload'
import CategoryIcon from '../components/CategoryIcon'
import NewPost from '../components/NewPost'
import Page, { Loading } from '../components/Page'
import PageEnd from '../components/PageEnd'
import PostCard from '../components/PostCard'
import usePages from '../usePages'

const FILTERS = [{ value: '', label: 'All creators' }, ...Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: `${c.label}s` }))]
const sticky = { position: 'sticky', top: 64, flexShrink: 0 }

function Welcome() {
  const { user, isCreator } = useAuth()
  return (
    <Card>
      {user ? (
        <VStack gap={2} hAlign="center">
          <AvatarUpload size={60} />
          <VStack hAlign="center">
            <Text weight="bold">{displayName(user)}</Text>
            <Text type="supporting" color="secondary">{isCreator ? 'Creator account' : 'Audience account'}</Text>
          </VStack>
          <Button variant="primary" width="100%" label={isCreator ? 'Open my studio' : 'Hire a creator'} href={isCreator ? '/studio' : '/explore'} />
        </VStack>
      ) : (
        <VStack gap={3} hAlign="center">
          <Heading level={4} accessibilityLevel={2}>Welcome to fovi</Heading>
          <Text color="secondary" justify="center" display="block">The professional network for videographers, photographers and drone pilots.</Text>
          <Button variant="primary" width="100%" label="Join now" href="/register" />
        </VStack>
      )}
    </Card>
  )
}

export default function Feed() {
  const { user, isCreator } = useAuth()
  const [category, setCategory] = useState('')
  const list = usePages('/posts/', category ? { category } : {}, 20)
  const { items: posts, setItems: setPosts } = list
  const [creators, setCreators] = useState([])
  const hasLeft = useMediaQuery('(min-width: 820px)')
  const hasRight = useMediaQuery('(min-width: 1100px)')

  useEffect(() => { api.get('/creators/').then((r) => setCreators(r.data)).catch(() => {}) }, [])

  return (
    <Page>
      <VisuallyHidden as="h1">Feed</VisuallyHidden>
      <HStack gap={4} vAlign="start">
        {hasLeft && (
          <VStack gap={4} width={240} style={sticky}>
            <Welcome />
            <Card>
              <List edge="outset" header={<Heading level={4} accessibilityLevel={2}>Filter feed</Heading>}>
                {FILTERS.map((f) => (
                  <ListItem key={f.value} label={f.label} startContent={f.value ? <CategoryIcon category={f.value} color="secondary" /> : <Icon icon={Users} size="sm" color="secondary" />} isSelected={category === f.value} onClick={() => setCategory(f.value)} />
                ))}
              </List>
            </Card>
          </VStack>
        )}

        <StackItem size="fill" style={{ minWidth: 0 }}>
          <VStack gap={4}>
            {!hasLeft && (!user || !user.avatar) && <Welcome />}
            {!hasLeft && (
              <TabList value={category || 'all'} onChange={(v) => setCategory(v === 'all' ? '' : v)} aria-label="Filter feed">
                {FILTERS.map((f) => <Tab key={f.value} value={f.value || 'all'} label={f.value ? f.label : 'All'} />)}
              </TabList>
            )}
            {isCreator && <Card><NewPost onCreated={(p) => setPosts((all) => [p, ...(all || [])])} /></Card>}
            {!posts && !list.failed && <Loading label="Loading feed…" />}
            {posts?.length === 0 && <Card><EmptyState title="No posts yet" description="New work from creators will show up here." /></Card>}
            {posts?.map((p) => <PostCard key={p.id} post={p} onDelete={(id) => setPosts((all) => all.filter((x) => x.id !== id))} />)}
            <PageEnd list={list} />
          </VStack>
        </StackItem>

        {hasRight && (
          <VStack width={280} style={sticky}>
            <Card>
              <VStack gap={2}>
                <List edge="outset" header={<Heading level={4} accessibilityLevel={2}>Creators on fovi</Heading>}>
                  {creators.filter((c) => c.id !== user?.creator_id).slice(0, 5).map((c) => (
                    <ListItem
                      key={c.id} href={`/creators/${c.id}`} startContent={<Avatar user={c.user} size={36} />}
                      label={displayName(c.user)} description={CATEGORIES[c.category].label}
                    />
                  ))}
                </List>
                <Link href="/explore">See all creators</Link>
              </VStack>
            </Card>
          </VStack>
        )}
      </HStack>
    </Page>
  )
}
