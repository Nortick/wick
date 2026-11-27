/** An RGB colour, channels 0..255 (fractions are rounded when the colour is written out). */
export type Rgb = readonly [number, number, number]

/** `#RRGGBB` → RGB. */
export const hexToRgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

/** Multiplies every channel: `scale(c, 0.3)` is the colour at 30 % brightness. */
export const scale = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k]

/** Linear blend from `a` (t = 0) to `b` (t = 1). */
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** RGB (+ alpha) → `#RRGGBBAA`, the colour format of the display API. */
export const toHex = (c: Rgb, alpha = 255): string =>
  '#' +
  [c[0], c[1], c[2], alpha]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

/** Blends a `#RRGGBBAA` colour with white: `towardWhite` goes colour → white, otherwise white → colour. */
export function blendWhite(hex: string, t: number, towardWhite: boolean): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return toHex(
    c.map((v) => (towardWhite ? v + (255 - v) * t : 255 + (v - 255) * t)) as unknown as Rgb,
  )
}

export const WHITE: Rgb = [255, 255, 255]
export const GREEN = hexToRgb('#2DE178')
export const GOLD = hexToRgb('#FFB030')
export const ERROR_RED = hexToRgb('#FF2D2D')
/** Second line of two-line screens. */
export const SUBTITLE_GREY: Rgb = [150, 150, 158]
/** Idle and pause screens. */
export const IDLE_GREY: Rgb = [170, 176, 190]
/** Burnt text: the part of a text the fuse has already passed. */
export const BURNT = '#555860FF'

/**
 * The track colours the settings offer. Each one has its own set of fuse animations
 * (`tk_<skin>`, `tkf_<skin>`), a section in the selector gradient (`sb.anim`) and a breathing colon (`cl_<RRGGBB>`).
 */
const SKINS: ReadonlyArray<readonly [string, Rgb]> = [
  ['red', [255, 74, 62]],
  ['orange', [255, 122, 26]],
  ['amber', [255, 176, 48]],
  ['green', [45, 225, 120]],
  ['cyan', [34, 211, 238]],
  ['blue', [60, 125, 255]],
  ['purple', [155, 92, 255]],
  ['pink', [255, 79, 163]],
]

/** Colours that have a `cl_<RRGGBB>.anim` breathing colon. */
export const COLON_COLOURS = ['FF4A3E', 'FF7A1A', 'FFB030', '2DE178', '22D3EE', '3C7DFF', '9B5CFF', 'FF4FA3']

const skinCache: Record<string, string> = {}

/** The animation skin closest to a colour, so a custom colour still gets a fuse. */
export function skinFor(c: Rgb): string {
  const key = c.join()
  const cached = skinCache[key]
  if (cached) return cached
  let best = 1e9
  let skin = SKINS[0][0]
  for (const [name, s] of SKINS) {
    const d = (c[0] - s[0]) ** 2 + (c[1] - s[1]) ** 2 + (c[2] - s[2]) ** 2
    if (d < best) {
      best = d
      skin = name
    }
  }
  return (skinCache[key] = skin)
}
