import { mediaUrl } from '../api'

const COLORS = {
  videographer: '#22364a',
  photographer: '#2f4a43',
  drone_pilot: '#6b4327',
}

/** Decorative banner: the creator's cover photo, or a plain colour for their category. */
export default function Cover({ category, image, height }) {
  const background = image ? `center / cover url("${mediaUrl(image)}")` : COLORS[category]
  return <div aria-hidden="true" className={image ? 'cover' : 'cover cover-marks'} style={{ height, flexShrink: 0, width: '100%', background }} />
}
