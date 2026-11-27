// Sending frames to the display. Only elements that changed are sent; elements that left the screen are first
// blanked (animations are parked off screen, so they stay loaded) and deleted later, when nothing else is going on.

import { request, tryRequest, withTimeout } from './api.ts'
import { ANIM_DIR, type DisplayElement } from './elements.ts'
import { currentFrame } from './screens.ts'
import { APP_ID, APP_NAME, ui } from './state.ts'
import { withTransition } from './transition.ts'

/** What the display shows now: element id → JSON as last sent. */
let drawn: Record<string, string> = {}
/** Element id → type, also for elements no longer on screen. */
const types: Record<string, DisplayElement['type']> = {}
/** Key of the frame on screen. */
let shownKey = ''
/** The app's old elements were cleared at start (and again after an error). */
let cleared = false

let drawing = false
let drawStarted = 0
let redrawQueued = false
/** No frames before this time (back-off after an error). */
let pausedUntil = 0
/** Keep redrawing every frame until this time, while a transition runs. */
let animateUntil = 0

export const isDrawing = (): boolean => drawing

export function drawnElements(): DisplayElement[] {
  const out: DisplayElement[] = []
  for (const id of Object.keys(drawn)) {
    try {
      out.push(JSON.parse(drawn[id]) as DisplayElement)
    } catch {
      // skip
    }
  }
  return out
}

export function keepAnimatingUntil(t: number): void {
  animateUntil = t
}

/** The invisible stand-in for an element that left the screen. */
function blank(id: string): DisplayElement {
  let last: DisplayElement | undefined
  try {
    last = JSON.parse(drawn[id]) as DisplayElement
  } catch {
    // keep undefined
  }
  if (types[id] === 'animation') {
    return last
      ? { ...last, x: 200 }
      : { id, type: 'animation', path: ANIM_DIR + 'cl_blank.anim', x: 80, y: 0, loop: true, z_index: 0 }
  }
  if (types[id] === 'rectangle') {
    return { id, type: 'rectangle', x: 0, y: 0, width: 1, height: 1, fill: 'solid', fill_colors: ['#00000000'], border_width: 0, z_index: 0 }
  }
  return { id, type: 'text', text: ' ', font: 'small', x: 0, y: 0, align: 'top_left', color: '#00000000', z_index: 0 }
}

async function sendElements(elements: DisplayElement[]): Promise<void> {
  const body: Record<string, unknown> = { application_name: APP_ID, priority: 50, elements }
  if (ui.led) body.led_notification_color = ui.led
  ui.led = undefined
  if (!(await tryRequest('POST', 'display/draw', body))) await withTimeout(request('POST', 'display/draw', body), 8000)
}

async function deleteElements(ids: string[]): Promise<void> {
  if (!ids.length) return
  try {
    if (await tryRequest('DELETE', 'display/draw', { application_name: APP_ID, element_ids: ids })) return
  } catch {
    return
  }
  try {
    await withTimeout(request('DELETE', 'display/draw', { application_name: APP_ID, element_ids: ids }))
  } catch {
    // the next frame overwrites them anyway
  }
}

async function drawFrame(): Promise<void> {
  const frame = withTransition(currentFrame(Date.now()))
  const inputSinceLastFrame = ui.inputAt
  ui.inputAt = 0
  if (frame.key === shownKey) return
  if (!cleared) {
    cleared = true
    drawn = {}
    await tryRequest('DELETE', 'display/draw', { application_name: APP_ID }).catch(() => false)
  }
  const next: Record<string, string> = {}
  const changed: DisplayElement[] = []
  const gone: string[] = []
  for (const e of frame.build()) {
    const json = JSON.stringify(e)
    next[e.id] = json
    types[e.id] = e.type
    if (drawn[e.id] !== json) changed.push(e)
  }
  for (const id in drawn) {
    if (id in next) continue
    const b = blank(id)
    const json = JSON.stringify(b)
    next[id] = json
    gone.push(id)
    if (drawn[id] !== json) changed.unshift(b)
  }
  if (changed.length) await sendElements(changed)
  drawn = next
  shownKey = frame.key
  // Many blanked elements: delete them, but not right after an input (the next frame matters more).
  if (gone.length >= 8 && !inputSinceLastFrame) {
    await deleteElements(gone)
    for (const id of gone) delete drawn[id]
  }
}

/** Draws the current frame now, or right after the one being sent. */
export async function requestFrame(): Promise<void> {
  const now = Date.now()
  if (now < pausedUntil) return
  // A send that hangs for 6 s no longer blocks new frames.
  if (drawing && now - drawStarted < 6e3) {
    redrawQueued = true
    return
  }
  drawing = true
  drawStarted = now
  try {
    if (ui.quitting) {
      const ids = Object.keys(drawn)
      drawn = {}
      await deleteElements(ids)
      return
    }
    await drawFrame()
  } catch (e) {
    console.error(`${APP_NAME}: draw ${e instanceof Error ? e.message : String(e)}`)
    shownKey = ''
    cleared = false
    pausedUntil = Date.now() + 300
    setTimeout(() => void requestFrame(), 350)
  } finally {
    drawing = false
    if (redrawQueued) {
      redrawQueued = false
      void requestFrame()
    } else if (Date.now() < animateUntil) {
      setTimeout(() => {
        shownKey = ''
        void requestFrame()
      }, 0)
    }
  }
}
