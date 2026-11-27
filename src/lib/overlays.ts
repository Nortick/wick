// Short messages shown over the current screen, one at a time. Any button press dismisses the one on screen.

import { app } from './state.ts'

export type OverlayHue = 'none' | 'green' | 'track'

export interface Overlay {
  id: number
  /** `msg`: two lines of text. `left`: time left to the track goal. `goal`: goal reached. `reset`: the reset-track question. */
  type: 'msg' | 'left' | 'goal' | 'reset'
  top: string
  bottom: string
  hue: OverlayHue
  /** How long it stays, ms. */
  dur: number
  /** When it first appeared (0 until drawn). */
  t0: number
  track: number
}

export const overlays: Overlay[] = []
let lastId = 0

/** Queues a message; `first` puts it in front of the others. At most 8 wait; the oldest waiting one is dropped. */
export function showOverlay(o: Partial<Overlay>, first = false): void {
  const full: Overlay = Object.assign(
    { id: ++lastId, type: 'msg', top: '', bottom: '', hue: 'none', dur: 2600, t0: 0, track: app.run.track } as Overlay,
    o,
  )
  if (first) overlays.unshift(full)
  else overlays.push(full)
  if (overlays.length > 8) overlays.splice(1, 1)
}

export function removeOverlays(match: (o: Overlay) => boolean): void {
  for (let i = overlays.length - 1; i >= 0; i--) if (match(overlays[i])) overlays.splice(i, 1)
}

/** Time left to the goal of a track, shown when it is picked. */
export function showTrackLeft(track: number): void {
  if (!app.settings.tracks[track]) return
  removeOverlays((o) => o.type === 'left')
  showOverlay({ type: 'left', track, dur: 2600 }, true)
}
