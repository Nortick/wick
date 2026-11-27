// Display elements and the built-in fonts' metrics.

import { SUBTITLE_GREY, toHex, type Rgb } from './color.ts'

export type Font = 'extra_large' | 'bold' | 'normal' | 'small'

export interface TextElement {
  id: string
  type: 'text'
  text: string
  font: Font
  x: number
  y: number
  align: 'top_mid' | 'top_left'
  /** Clips the text to this many pixels (and makes long text scroll). */
  width?: number
  color: string
  scroll_rate?: number
  scroll_start_delay?: number
  scroll_repeat_delay?: number
  z_index: number
}

export interface AnimationElement {
  id: string
  type: 'animation'
  path: string
  x: number
  y: number
  section?: string
  loop: boolean
  z_index: number
}

export interface RectElement {
  id: string
  type: 'rectangle'
  x: number
  y: number
  width: number
  height: number
  fill: 'solid'
  fill_colors: string[]
  border_width: number
  z_index: number
}

export type DisplayElement = TextElement | AnimationElement | RectElement

export const SCREEN_W = 72
export const ANIM_DIR = 'animations/'

/**
 * Glyph advances of the built-in fonts, in pixels including the gap after the glyph.
 * Each font: [default advance, { advance: glyphs with that advance }].
 */
const FONT_TABLE: Record<Font, [number, Record<number, string>]> = {
  extra_large: [8, { 3: ":.,!'", 4: ' -', 5: 'I1()', 6: '/', 7: 'EFJLTZ?+=', 9: 'MVW', 10: '&', 11: '%' }],
  bold: [7, { 2: ":'", 3: ',', 4: '.!-()', 5: ' I', 6: 'EFJL/', 8: 'NV&', 9: '%', 10: 'M', 11: 'W' }],
  normal: [6, { 2: ":'", 3: ',!()', 4: 'I.-', 5: ' JL/', 7: '&', 8: 'MW%' }],
  small: [5, { 2: " I:.,!'", 3: '1-/()', 4: 'JLTVXYZ023456789?+=', 6: 'MW' }],
}

const ADVANCES = {} as Record<Font, { fallback: number; glyphs: Record<string, number> }>
for (const font of Object.keys(FONT_TABLE) as Font[]) {
  const [fallback, groups] = FONT_TABLE[font]
  const glyphs: Record<string, number> = {}
  for (const advance in groups) for (const ch of groups[advance]) glyphs[ch] = +advance
  ADVANCES[font] = { fallback, glyphs }
}

/** Width of a text in pixels, without the gap after the last glyph. */
export function textWidth(text: string, font: Font): number {
  const { fallback, glyphs } = ADVANCES[font]
  let w = 0
  for (const ch of text) w += glyphs[ch] ?? fallback
  return w - 1
}

/** A centred line of text; one wider than the screen scrolls instead (and gets its own id, so the two never mix). */
export function textLine(id: string, text: string, font: Font, y: number, color: Rgb): TextElement {
  const hex = toHex(color)
  return textWidth(text, font) <= SCREEN_W
    ? { id, type: 'text', text, font, x: 36, y, align: 'top_mid', color: hex, z_index: 3 }
    : {
        id: id + 'n',
        type: 'text',
        text,
        font,
        x: 0,
        y,
        align: 'top_left',
        width: SCREEN_W,
        color: hex,
        scroll_rate: 1080,
        scroll_start_delay: 600,
        scroll_repeat_delay: 800,
        z_index: 3,
      }
}

/** One big line: a timer, a track name, a short word. */
export const bigText = (id: string, text: string, color: Rgb): TextElement =>
  textLine(id, text, 'extra_large', 1, color)

/** A bold line on top and a small one below it. */
export const twoLines = (top: string, bottom: string, color: Rgb, subColor: Rgb = SUBTITLE_GREY): TextElement[] => [
  textLine('t1', top, 'bold', -1, color),
  textLine('t2', bottom, 'small', 8, subColor),
]

export const rect = (id: string, x: number, y: number, width: number, height: number, color: Rgb, z = 1): RectElement => ({
  id,
  type: 'rectangle',
  x,
  y,
  width,
  height,
  fill: 'solid',
  fill_colors: [toHex(color)],
  border_width: 0,
  z_index: z,
})

/** Formats seconds as `MM:SS`, or `H:MM:SS` from an hour on. */
export function clock(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`
}

/** Formats seconds as `2H 05M` or `45M`. */
export function duration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}H ${pad2(m)}M` : `${m}M`
}

export const pad2 = (n: number): string => String(n).padStart(2, '0')
