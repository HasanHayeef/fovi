import { HStack } from '@astryxdesign/core/Stack'
import { Icon } from '@astryxdesign/core/Icon'
import { Text } from '@astryxdesign/core/Text'
import { MapPin } from 'lucide-react'
import { CATEGORIES } from '../api'
import CategoryIcon from './CategoryIcon'

/** A small icon followed by quiet text. */
function Meta({ icon, children }) {
  return (
    <HStack gap={1} vAlign="center">
      {icon}
      <Text type="supporting" color="secondary">{children}</Text>
    </HStack>
  )
}

export const CategoryMeta = ({ category }) => <Meta icon={<CategoryIcon category={category} size="xsm" color="secondary" />}>{CATEGORIES[category]?.label}</Meta>
export const LocationMeta = ({ location }) => <Meta icon={<Icon icon={MapPin} size="xsm" color="secondary" />}>{location}</Meta>
