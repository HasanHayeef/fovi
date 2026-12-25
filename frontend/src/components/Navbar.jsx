import { useLocation, useNavigate } from 'react-router-dom'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { NavIcon } from '@astryxdesign/core/NavIcon'
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import { Aperture } from 'lucide-react'
import { useAuth } from '../AuthContext'
import Avatar from './Avatar'

export default function Navbar() {
  const { user, logout, isCreator } = useAuth()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const isRoomy = useMediaQuery('(min-width: 1000px)')
  const links = [
    ['/', 'Feed'],
    ['/explore', 'Find creators'],
    ...(user ? [['/bookings', 'Bookings'], ['/messages', 'Messages']] : []),
    ...(isCreator ? [['/studio', 'My studio']] : []),
    ...(user ? [['/account', 'Account']] : []),
  ]

  return (
    <TopNav
      label="Main navigation"
      heading={<TopNavHeading heading="fovi" headingHref="/" logo={<NavIcon icon={<Icon icon={Aperture} size="sm" color="inherit" />} />} />}
      startContent={links.map(([href, label]) => (
        <TopNavItem key={href} href={href} label={label} isSelected={pathname === href} />
      ))}
      endContent={user ? (
        <>
          <Button
            variant="ghost"
            href={isCreator ? `/creators/${user.creator_id}` : '/bookings'}
            label={user.username}
            icon={<Avatar user={user} size={24} />}
            isIconOnly={!isRoomy}
            endContent={isRoomy ? <Badge variant={'neutral'} label={user.role} /> : undefined}
          />
          <Button label="Log out" onClick={() => { logout(); nav('/') }} />
        </>
      ) : (
        <>
          <Button label="Log in" href="/login" />
          <Button label="Join" href="/register" variant="primary" />
        </>
      )}
    />
  )
}
