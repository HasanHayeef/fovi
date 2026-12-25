// fovi's look: cool paper, blue-black ink, one orange for the main action.
// Based on Hallmark's Studio theme. After editing, run: npm run theme
import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

const paper = '#f3f7f8'
const sheet = '#fafcfd'
const shade = '#e7edee'
const line = '#c9d1d4'
const ink = '#0b1420'
const inkSoft = '#4c5963'
const signal = '#ee7a1c'
const signalInk = '#8f3f00' // the signal, dark enough to read as text

export const foviTheme = defineTheme({
  name: 'fovi',
  extends: neutralTheme,
  // Fonts belong here, not in tokens: the phone type scale is rebuilt from this
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: 'Geist Variable', fallbacks: 'ui-sans-serif, system-ui, sans-serif' },
    heading: { family: 'Hedvig Letters Serif', fallbacks: 'ui-serif, Georgia, serif', weight: 'normal' },
  },
  adaptations: {
    rules: [
      // Finger-sized controls on touch screens
      { when: { pointer: 'coarse' }, value: { tokens: { '--size-element-sm': '36px', '--size-element-md': '40px', '--size-element-lg': '48px' } } },
    ],
  },
  tokens: {
    '--color-accent': signal,
    '--color-on-accent': ink,
    '--color-accent-muted': shade,
    '--color-text-accent': signalInk,
    '--color-icon-accent': signalInk,
    '--color-text-primary': ink,
    '--color-text-secondary': inkSoft,
    '--color-icon-primary': ink,
    '--color-icon-secondary': inkSoft,
    '--color-background-body': paper,
    '--color-background-card': sheet,
    '--color-background-surface': sheet,
    '--color-background-popover': sheet,
    '--color-background-muted': shade,
    '--color-border': line,
    '--color-border-control': '#7d8a92',
    '--color-border-emphasized': '#9aa6ad',
    '--focus-outline-color': ink,
    '--shadow-inset-hover': `inset 0 0 0 1px ${ink}`,
    '--shadow-inset-selected': `inset 0 0 0 2px ${ink}`,
    '--radius-inner': '4px',
    '--radius-element': '6px',
    '--radius-container': '8px',
    '--radius-page': '8px',
    '--radius-chat': '8px',
  },
  components: {
    'app-shell': { 'variant:section': { backgroundColor: paper } },
    'app-shell-header': { 'variant:section': { backgroundColor: paper } },
    heading: {
      base: { fontWeight: 400, letterSpacing: '-0.012em' },
      ...Object.fromEntries([1, 2, 3].map((n) => [`level:${n}`, { fontWeight: 400 }])),
      // Small headings read better in the text font
      ...Object.fromEntries([4, 5, 6].map((n) => [`level:${n}`, { fontFamily: 'var(--font-family-body)', fontWeight: 600, letterSpacing: 'normal' }])),
    },
    button: {
      base: { fontWeight: 500 },
      'variant:primary': { boxShadow: `inset 0 0 0 1px ${ink}` },
      'variant:secondary': { backgroundColor: 'transparent', boxShadow: `inset 0 0 0 1px ${ink}` },
      // Days in the availability calendar
      'variant:day-available': { backgroundColor: sheet, color: ink, boxShadow: `inset 0 0 0 1px ${line}` },
      'variant:day-unavailable': { backgroundColor: 'transparent', color: inkSoft },
      'variant:day-booked': { backgroundColor: ink, color: paper },
    },
    'top-nav-item': {
      base: { backgroundColor: 'transparent' },
      selected: { backgroundColor: 'transparent', textDecoration: 'underline', textDecorationColor: signal, textDecorationThickness: '2px', textUnderlineOffset: '8px' },
    },
    // Your own messages in ink, theirs on grey
    'chat-message-bubble': { 'sender:user': { backgroundColor: ink, color: paper } },
    'avatar-fallback': { base: { backgroundColor: '#d5dee1', color: ink } },
  },
})
