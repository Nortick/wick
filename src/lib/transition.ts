// Phase change: the old screen fades to black with its digits going white, then the new screen fades in
// with white digits that count up to the new time and settle into their colour.

import { blendWhite } from './color.ts'
import { ANIM_DIR, type AnimationElement, type DisplayElement } from './elements.ts'
import { drawnElements, keepAnimatingUntil } from './display.ts'
import type { Frame } from './screens.ts'
import { currentTrack, app } from './state.ts'

interface Transition {
  start: number
  /** Length of the fade out and of the fade in, ms. */
  step: number
  /** The screen as it was when the phase changed. */
  snapshot: DisplayElement[]
}

let tr: Transition | null = null

/** Where an element is parked off screen to keep its animation loaded. */
const PARKED_X = [200, 80]
const TRANSPARENT = '#00000000'

export function startTransition(fast: boolean): void {
  if (tr && Date.now() - tr.start < tr.step * 2 + 300) return
  const step = fast ? 150 : 180
  tr = {
    start: Date.now(),
    step,
    snapshot: drawnElements().filter(
      (e) =>
        PARKED_X.indexOf(e.x) < 0 &&
        !('color' in e && e.color === TRANSPARENT) &&
        !('fill_colors' in e && e.fill_colors[0] === TRANSPARENT),
    ),
  }
  keepAnimatingUntil(tr.start + 2 * step + 350)
}

/** 1 = fading out, 2 = fading in, 3 = settling, 0 = no transition. */
function stage(): number {
  if (!tr) return 0
  const z = Date.now() - tr.start
  if (z < tr.step) return 1
  if (z < 2 * tr.step) return 2
  if (z < 2 * tr.step + 300) return 3
  tr = null
  return 0
}

/** Progress within a stage in two steps: 0.5, then 1. */
const progress = (z: number, step: number): number => Math.min(1, Math.ceil((z / step) * 2) / 2)

/** Fade-in progress while fading in, else -1. */
export function fadeIn(): number {
  return stage() === 2 && tr ? progress(Date.now() - tr.start - tr.step, tr.step) : -1
}

/** While fading in, a timer counts up to its value (ease out); count up timers just show their value. */
export function countUp(seconds: number): number {
  const q = fadeIn()
  return q < 0 || (currentTrack().mode === 'open' && app.run.state === 'run')
    ? seconds
    : Math.round(seconds * (1 - Math.pow(1 - q, 3)))
}

/** Fade-in colour of the timer digits: white first, then the digit colour. */
export const fadeInColour = (hex: string, q: number): string => blendWhite(hex, q, false)

/** Old screen element, as it fades out: digits go white, mask copies drop, the breathing colon becomes a plain one. */
function fadingOut(e: DisplayElement, q: number): DisplayElement | null {
  if (/^m\d/.test(e.id)) return null
  if (/^a\d/.test(e.id) && e.type === 'text') return { ...e, color: blendWhite(e.color, q, true), z_index: 5 }
  if (/^k\d/.test(e.id)) {
    const m = String((e as AnimationElement).path).match(/cl_(\w{6})/)
    return {
      id: 'a' + e.id.slice(1),
      type: 'text',
      text: ':',
      font: 'extra_large',
      x: e.x,
      y: 1,
      align: 'top_left',
      color: blendWhite('#' + (m ? m[1] : 'FFFFFF') + 'FF', q, true),
      z_index: 5,
    }
  }
  return e
}

const fade = (section: string, x: number): AnimationElement => ({
  id: 'fd',
  type: 'animation',
  path: ANIM_DIR + 'fade.anim',
  x,
  y: 0,
  section,
  loop: true,
  z_index: 4,
})

/** Wraps a frame in the transition, when one runs. */
export function withTransition(f: Frame): Frame {
  const s = stage()
  if (!s || !tr) return f
  if (s === 1) {
    const q = progress(Date.now() - tr.start, tr.step)
    const els: DisplayElement[] = []
    for (const e of tr.snapshot) {
      const out = fadingOut(e, q)
      if (out) els.push(out)
    }
    els.push(fade('outf', 0))
    return { key: 'tro' + q, build: () => els }
  }
  if (s === 2) return { key: f.key + '|tri' + fadeIn(), build: () => f.build().concat([fade('inf', 0)]) }
  // Settled: the fade element is parked off screen.
  return { key: f.key + '|trx', build: () => f.build().concat([fade('in', 200)]) }
}
