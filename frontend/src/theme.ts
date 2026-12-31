import type { Look } from './api'

/**
 * The two colours a user picks.
 * - primary: buttons, links, the active menu item
 * - surface: top bar, phone bottom bar, side panels
 */
export const PRESETS = [
  { name: 'Okyanus', primaryColor: '#1F6FEB', surfaceColor: '#0F2741' },
  { name: 'Turkuaz', primaryColor: '#0D9488', surfaceColor: '#134E4A' },
  { name: 'Orman', primaryColor: '#2F9E44', surfaceColor: '#1B3A2A' },
  { name: 'Altın', primaryColor: '#DCB20D', surfaceColor: '#261C15' },
  { name: 'Gün batımı', primaryColor: '#E8590C', surfaceColor: '#3B1F14' },
  { name: 'Böğürtlen', primaryColor: '#C2255C', surfaceColor: '#3A1530' },
  { name: 'Mor', primaryColor: '#7048E8', surfaceColor: '#221A3F' },
  { name: 'Grafit', primaryColor: '#495057', surfaceColor: '#F1F3F5' },
]

/** Same as the defaults of the User model */
export const DEFAULT_LOOK: Look = {
  colorScheme: 'LIGHT',
  primaryColor: '#1F6FEB',
  surfaceColor: '#0F2741',
}

const STORAGE_KEY = 'pdf-extraction-look'
const HEX = /^#[0-9A-F]{6}$/

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))

/** `amount` of `target` mixed into `hex` (0: unchanged, 1: target). */
function mix(hex: string, target: string, amount: number) {
  const to = rgb(target)
  const parts = rgb(hex).map((from, i) => Math.round(from + (to[i]! - from) * amount))
  return `#${parts.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((value) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

const isLight = (hex: string) => luminance(hex) > 0.4

/** Text colour that reads on `hex`. */
export const readableOn = (hex: string) => (isLight(hex) ? '#14171A' : '#FFFFFF')

/** `hex` darkened or lightened until it reads as text on `background`. */
function readableText(hex: string, background: string) {
  const target = isLight(background) ? '#000000' : '#FFFFFF'
  const base = luminance(background)
  for (let amount = 0; amount < 1; amount += 0.08) {
    const color = mix(hex, target, amount)
    const [low, high] = [luminance(color), base].sort((a, b) => a - b)
    if ((high! + 0.05) / (low! + 0.05) >= 4.6) return color
  }
  return target
}

function surfaceVariables(surface: string, primary: string) {
  const dark = !isLight(surface)
  const ink = dark ? '255 255 255' : '20 23 26'
  return {
    '--bar': surface,
    '--on-bar': readableOn(surface),
    '--on-bar-dimmed': `rgb(${ink} / ${dark ? 0.72 : 0.68})`,
    '--bar-hover': `rgb(${ink} / ${dark ? 0.08 : 0.06})`,
    '--bar-active': `rgb(${ink} / ${dark ? 0.14 : 0.09})`,
    '--bar-accent': mix(primary, dark ? '#FFFFFF' : '#000000', dark ? 0.52 : 0.16),
  }
}

export function applyLook({ colorScheme, primaryColor, surfaceColor }: Look) {
  const root = document.documentElement
  root.style.colorScheme = { LIGHT: 'light', DARK: 'dark', AUTO: 'light dark' }[colorScheme]
  // A light top bar would glare in dark mode
  const darkSurface = isLight(surfaceColor) ? mix(surfaceColor, '#1A1B1E', 0.82) : surfaceColor
  const light = surfaceVariables(surfaceColor, primaryColor)
  const dark = surfaceVariables(darkSurface, primaryColor)
  for (const [key, value] of Object.entries(light)) {
    root.style.setProperty(key, `light-dark(${value}, ${dark[key as keyof typeof dark]})`)
  }
  root.style.setProperty('--accent', primaryColor)
  root.style.setProperty('--on-accent', readableOn(primaryColor))
  root.style.setProperty('--accent-hover', mix(primaryColor, '#000000', 0.16))
  root.style.setProperty(
    '--accent-ink',
    `light-dark(${readableText(primaryColor, '#FFFFFF')}, ${readableText(primaryColor, '#242629')})`,
  )
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ colorScheme, primaryColor, surfaceColor }))
  } catch {
    // Storage may be blocked; the look still comes from the account
  }
}

/** The last look of this browser, for the sign-in page and the first paint. */
export function applyStoredLook() {
  let look = DEFAULT_LOOK
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Look | null
    if (
      stored &&
      HEX.test(stored.primaryColor) &&
      HEX.test(stored.surfaceColor) &&
      ['LIGHT', 'DARK', 'AUTO'].includes(stored.colorScheme)
    ) {
      look = stored
    }
  } catch {
    // Unreadable value: use the default look
  }
  applyLook(look)
}
