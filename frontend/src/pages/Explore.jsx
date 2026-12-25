import { useEffect, useState } from 'react'
import { Card } from '@astryxdesign/core/Card'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { DateInput } from '@astryxdesign/core/DateInput'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { CATEGORIES, displayName, money } from '../api'
import Avatar from '../components/Avatar'
import CategoryIcon from '../components/CategoryIcon'
import Cover from '../components/Cover'
import { LocationMeta } from '../components/Meta'
import Page, { Loading } from '../components/Page'
import PageEnd from '../components/PageEnd'
import usePages from '../usePages'

const CATEGORY_OPTIONS = [{ value: 'all', label: 'All categories' }, ...Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label }))]

function CreatorCard({ creator: c }) {
  const cat = CATEGORIES[c.category]
  return (
    <ClickableCard label={`${displayName(c.user)}, ${cat.label}`} href={`/creators/${c.id}`} padding={0} height="100%" style={{ overflow: 'hidden' }}>
      <VStack height="100%">
        <Cover category={c.category} height={64} />
        <VStack gap={2} padding={4} hAlign="center" style={{ marginTop: -48, flexGrow: 1 }}>
          <Avatar user={c.user} size={64} style={{ borderRadius: '50%', boxShadow: '0 0 0 4px var(--color-background-card)' }} />
          <Text weight="bold">{displayName(c.user)}</Text>
          <Token label={cat.label} icon={<CategoryIcon category={c.category} size="xsm" />} color="gray" />
          <Text color="secondary" justify="center" display="block">{c.headline || 'No headline yet'}</Text>
          {c.location && <LocationMeta location={c.location} />}
          <VStack gap={2} width="100%" style={{ marginTop: 'auto' }}>
            <Divider />
            <HStack hAlign="between">
              <Text type="supporting" color="secondary">{c.post_count} {c.post_count === 1 ? 'post' : 'posts'}</Text>
              <Text type="supporting" color="secondary">{c.starting_price ? `from ${money(c.starting_price)}` : 'No packages yet'}</Text>
            </HStack>
          </VStack>
        </VStack>
      </VStack>
    </ClickableCard>
  )
}

export default function Explore() {
  const [filters, setFilters] = useState({ category: '', search: '', available_on: '' })
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v || '' }))

  // Wait for a pause in typing before searching
  const [params, setParams] = useState({})
  useEffect(() => {
    const t = setTimeout(() => setParams(Object.fromEntries(Object.entries(filters).filter(([, v]) => v))), 250)
    return () => clearTimeout(t)
  }, [filters])
  const list = usePages('/creators/', params, 48)
  const creators = list.items

  return (
    <Page>
      <Heading level={1}>Find a creator</Heading>
      <Card>
        <Grid columns={{ minWidth: 220, max: 3 }} gap={4}>
          <TextInput label="Search" startIcon="search" placeholder="Name, city, style…" hasClear value={filters.search} onChange={set('search')} />
          <Selector label="Category" options={CATEGORY_OPTIONS} value={filters.category || 'all'} onChange={(v) => set('category')(v === 'all' ? '' : v)} />
          <DateInput label="Free on" hasClear weekStartsOn="mon" placeholder="Any date" value={filters.available_on || undefined} onChange={set('available_on')} />
        </Grid>
      </Card>
      {!creators && !list.failed && <Loading />}
      {creators?.length === 0 && <Card><EmptyState title="No creators match those filters" description="Try another category or date." /></Card>}
      <Grid columns={{ minWidth: 250, repeat: 'fill' }} gap={4}>
        {creators?.map((c) => <CreatorCard key={c.id} creator={c} />)}
      </Grid>
      <PageEnd list={list} />
    </Page>
  )
}
