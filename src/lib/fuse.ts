// The fuse: a looping animation behind the screen that burns from right to left as the phase runs out
// (during a break it fills up instead, in green). Text the fuse has passed turns dark grey.

import { BURNT, COLON_COLOURS, scale, skinFor, toHex, type Rgb } from './color.ts'
import { ANIM_DIR, textWidth, type DisplayElement, type TextElement } from './elements.ts'
import { app, trackRgb, ui } from './state.ts'
import { fadeIn, fadeInColour } from './transition.ts'

export interface FuseLayers {
  els: DisplayElement[]
  /** x of the burning seam, or -1 when there is no fuse. */
  seam: number
}

/** Seam position for a fraction of the phase left: 1 = right edge. */
const seamAt = (fraction: number): number => Math.round(71 * Math.max(0, Math.min(1, fraction)))

/** Background, burnt part and burning front. Frozen (paused, or under the track selector) they hold still. */
export function fuseLayers(): FuseLayers {
  const run = app.run
  const paused = run.state === 'pause'
  const frozen = paused || ui.view === 'select'
  const skin = run.state === 'break' ? 'green' : skinFor(trackRgb())
  const els: DisplayElement[] = [
    { id: 'bg', type: 'animation', path: `${ANIM_DIR}tk_${skin}.anim`, x: 0, y: 0, section: frozen ? 'pz' : 'loop', loop: true, z_index: 0 },
  ]
  if (!app.settings.fuse || !run.phaseEnd || !run.phaseLen) return { els, seam: -1 }
  let f = paused ? run.phaseLeft / run.phaseLen : (run.phaseEnd - Date.now()) / run.phaseLen
  if (run.state === 'break') f = 1 - f
  const seam = seamAt(f)
  els.push(
    { id: 'fu', type: 'animation', path: `${ANIM_DIR}fu.anim`, x: Math.max(0, Math.min(71, seam + 5)), y: 0, section: frozen ? 'pz' : 'k', loop: true, z_index: 1 },
    { id: 'fsp', type: 'animation', path: `${ANIM_DIR}tkf_${skin}.anim`, x: seam - 5, y: 0, section: frozen ? 'pz' : 'loop', loop: true, z_index: 2 },
  )
  return { els, seam }
}

/**
 * Keeps the selector gradient loaded off screen while the timer runs, so opening the selector does not wait for it.
 * Its section is the track's colour.
 */
export const selectorPreload = (): DisplayElement => ({
  id: 'sb',
  type: 'animation',
  path: ANIM_DIR + 'sb.anim',
  x: 200,
  y: 0,
  section: skinFor(trackRgb()),
  loop: true,
  z_index: 3,
})

/**
 * Burns centred text at the seam: the part right of the seam turns grey, the part left of it keeps its colour
 * (a colour copy clipped to the seam on top of a grey copy). Timer digits (a*, k*, m*) burn on their own.
 */
export function burnText(els: DisplayElement[], seam: number): DisplayElement[] {
  const run = app.run
  if (seam < 0 || !(run.state === 'run' || run.state === 'break')) return els
  const out: DisplayElement[] = []
  for (const e of els) {
    if (e.type !== 'text' || e.width || e.align !== 'top_mid' || /^[akm]\d/.test(e.id)) {
      out.push(e)
      continue
    }
    const w = textWidth(e.text, e.font) + 1
    const left = e.x - (w >> 1)
    if (seam >= left + w) {
      out.push(e)
      continue
    }
    const burnt: TextElement = { ...e, x: left, align: 'top_left', color: BURNT }
    out.push(burnt)
    if (seam > left) out.push({ ...burnt, id: e.id + 'm', color: e.color, width: seam - left, z_index: (e.z_index || 3) + 1 })
  }
  return out
}

/** Timer digits are laid out on a fixed grid: 8 px per digit, 4 px per colon. */
const cellWidth = (ch: string): number => (ch === ':' ? 4 : 8)

/**
 * The timer, one element per character so each digit burns on its own.
 * `progress`: fraction of the phase left (0..1), -1 for count up, -2 for paused.
 */
export function timerDigits(text: string, color: Rgb, progress = -1): DisplayElement[] {
  const run = app.run
  const fadeQ = fadeIn()
  const hex = toHex(color)
  const paused = progress === -2
  const pausedColon = paused ? toHex(scale(color, 0.45)) : hex
  // The breathing colon animation exists for the palette colours only.
  const breathingColon = fadeQ < 0 && run.state === 'run' && !paused && COLON_COLOURS.indexOf(hex.slice(1, 7)) >= 0
  const secondNow = Math.floor(Date.now() / 1e3)
  const barColor = toHex(scale(color, 0.85 + 0.15 * Math.cos((secondNow * Math.PI) / 2)))
  const fraction = paused
    ? run.phaseEnd && run.phaseLen
      ? run.phaseLeft / run.phaseLen
      : -1
    : run.state === 'break' && progress >= 0
      ? 1 - progress
      : progress
  const burning = fraction >= 0 && app.settings.fuse
  const seam = burning ? seamAt(fraction) : 99

  let width = 0
  for (const ch of text) width += cellWidth(ch)
  let x = Math.round((72 - width) / 2)
  let i = 0
  const els: DisplayElement[] = []
  for (const ch of text) {
    const cell = cellWidth(ch)
    const glyph = textWidth(ch, 'extra_large') + 1
    const left = x + (cell >> 1) - (ch === ':' ? 1 : 0) - (glyph >> 1)
    const lit = seam - left
    const fullyLit = lit >= glyph
    if (ch === ':' && breathingColon && fullyLit) {
      els.push({ id: 'k' + i, type: 'animation', path: `${ANIM_DIR}cl_${hex.slice(1, 7)}.anim`, x, y: 5, loop: true, z_index: 3 })
    } else {
      els.push({
        id: 'a' + i,
        type: 'text',
        text: ch,
        font: 'extra_large',
        x: left,
        y: 1,
        align: 'top_left',
        color: fadeQ >= 0 ? fadeInColour(hex, fadeQ) : paused ? (ch === ':' ? pausedColon : hex) : fullyLit ? hex : BURNT,
        z_index: fadeQ >= 0 ? 5 : 3,
      })
    }
    // A digit the seam cuts through: its lit part on top of the burnt one.
    if (fadeQ < 0 && !paused && !fullyLit && lit > 0) {
      els.push({ id: 'm' + i, type: 'text', text: ch, font: 'extra_large', x: left, y: 1, align: 'top_left', width: lit, color: hex, z_index: 4 })
    }
    x += cell
    i++
  }
  // Without a fuse, a thin progress bar at the bottom.
  if (!burning && progress >= 0) {
    els.push({
      id: 'pb',
      type: 'rectangle',
      x: 0,
      y: 15,
      width: Math.max(1, Math.round(72 * Math.min(1, progress))),
      height: 1,
      fill: 'solid',
      fill_colors: [barColor],
      border_width: 0,
      z_index: 3,
    })
  }
  return els
}
