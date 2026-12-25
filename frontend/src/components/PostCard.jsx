import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Link } from '@astryxdesign/core/Link'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Timestamp } from '@astryxdesign/core/Timestamp'
import { useToast } from '@astryxdesign/core/Toast'
import { ToggleButton } from '@astryxdesign/core/ToggleButton'
import { CalendarPlus, Heart, MessageCircle, Trash2 } from 'lucide-react'
import api, { displayName, errorText, mediaUrl, safeUrl } from '../api'
import { useAuth } from '../AuthContext'
import { loginHref } from '../nextPage'
import Avatar from './Avatar'
import { CategoryMeta, LocationMeta } from './Meta'

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Post text with its web addresses turned into links. */
function Linked({ text }) {
  return text.split(/(https?:\/\/[^\s]+)/).map((part, i) => (i % 2 ? <Link key={i} href={part} target="_blank" rel="noreferrer">{part.replace(/^https?:\/\//, '')}</Link> : part))
}

export default function PostCard({ post, onDelete }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const dialog = useImperativeAlertDialog()
  const [liked, setLiked] = useState(post.liked)
  const [likes, setLikes] = useState(post.like_count)
  const [comments, setComments] = useState(post.comments || []) // the latest ones
  const [commentCount, setCommentCount] = useState(post.comment_count)
  const [showComments, setShowComments] = useState(false)
  const [text, setText] = useState('')
  const author = post.creator.user
  const mine = user && user.id === author.id
  const fail = (err) => toast({ type: 'error', body: errorText(err) })

  const toggleLike = async () => {
    if (!user) return nav(loginHref())
    try {
      const r = await api.post(`/posts/${post.id}/like/`)
      setLiked(r.data.liked)
      setLikes(r.data.like_count)
    } catch (err) { fail(err) }
  }

  const addComment = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    try {
      const r = await api.post(`/posts/${post.id}/comment/`, { text })
      setComments([...comments, r.data])
      setCommentCount((n) => n + 1)
      setText('')
    } catch (err) { fail(err) }
  }

  const remove = () => dialog.show({
    title: 'Delete this post?',
    description: "It will be removed from the feed and your profile. This can't be undone.",
    actionLabel: 'Delete',
    onAction: async () => {
      dialog.hide()
      try {
        await api.delete(`/posts/${post.id}/`)
        onDelete?.(post.id)
      } catch (err) { fail(err) }
    },
  })

  return (
    <Card>
      {dialog.element}
      <VStack gap={3} as="article">
        <HStack gap={3} vAlign="center">
          <Avatar user={author} size={40} href={`/creators/${post.creator.id}`} />
          <StackItem size="fill">
            <VStack>
              <Link href={`/creators/${post.creator.id}`} color="primary" weight="bold">{displayName(author)}</Link>
              <HStack gap={2} wrap="wrap" vAlign="center">
                <CategoryMeta category={post.creator.category} />
                <Timestamp value={post.created_at} />
                {post.location && <LocationMeta location={post.location} />}
              </HStack>
            </VStack>
          </StackItem>
          {mine && <IconButton label="Delete post" variant="ghost" icon={<Icon icon={Trash2} color="inherit" />} onClick={remove} />}
        </HStack>

        <VStack gap={1}>
          {post.title && <Heading level={3} accessibilityLevel={2}>{post.title}</Heading>}
          {post.body && <Text as="p" display="block" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Linked text={post.body} /></Text>}
        </VStack>
        {post.image && (
          <img src={mediaUrl(post.image)} alt={post.title || `Photo by ${displayName(author)}`} loading="lazy" style={{ display: 'block', width: '100%', maxHeight: 520, objectFit: 'cover', borderRadius: 'var(--radius-element)' }} />
        )}
        {safeUrl(post.link) && (
          <Card variant="muted" padding={2}>
            <Link href={post.link} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
              {post.link.replace(/^https?:\/\//, '')}
            </Link>
          </Card>
        )}

        <Divider />
        <HStack gap={1} wrap="wrap">
          <ToggleButton
            label={count(likes, 'like')} isPressed={liked} onPressedChange={toggleLike}
            icon={<Icon icon={Heart} color="inherit" />} pressedIcon={<Icon icon={Heart} color="error" fill="currentColor" />}
          />
          <Button
            variant="ghost" label={count(commentCount, 'comment')} aria-expanded={showComments}
            icon={<Icon icon={MessageCircle} color="inherit" />} onClick={() => setShowComments(!showComments)}
          />
          {!mine && <Button variant="ghost" label="Hire" icon={<Icon icon={CalendarPlus} color="inherit" />} href={`/creators/${post.creator.id}?tab=book`} />}
        </HStack>

        {showComments && (
          <VStack gap={3}>
            {commentCount > comments.length && <Text type="supporting" color="secondary">Showing the latest {comments.length}</Text>}
            {comments.map((c) => (
              <HStack key={c.id} gap={2} vAlign="start">
                <Avatar user={c.user} size={28} />
                <Card variant="muted" padding={2}>
                  <Text weight="bold" display="block">{displayName(c.user)}</Text>
                  <Text display="block" style={{ overflowWrap: 'anywhere' }}>{c.text}</Text>
                </Card>
              </HStack>
            ))}
            {user ? (
              <form onSubmit={addComment}>
                <HStack gap={2}>
                  <StackItem size="fill"><TextInput label="Comment" isLabelHidden placeholder="Write a comment…" value={text} onChange={setText} /></StackItem>
                  <Button type="submit" label="Post" variant="primary" isDisabled={!text.trim()} />
                </HStack>
              </form>
            ) : <Link href={loginHref()}>Log in to comment</Link>}
          </VStack>
        )}
      </VStack>
    </Card>
  )
}
