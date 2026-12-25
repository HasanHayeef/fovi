import { Icon } from '@astryxdesign/core/Icon'
import { Camera, Drone, Video } from 'lucide-react'

const ICONS = { videographer: Video, photographer: Camera, drone_pilot: Drone }

export default function CategoryIcon({ category, size = 'sm', color = 'inherit' }) {
  return ICONS[category] ? <Icon icon={ICONS[category]} size={size} color={color} /> : null
}
