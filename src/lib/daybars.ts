// "Day in bars" standby: today as 24 hourly bars. A bar's height is the minutes worked in that hour,
// its colour the track worked most in it. The day starts at the "new day" time from the settings.

import { scale, WHITE, type Rgb } from './color.ts'
import { rect, type DisplayElement } from './elements.ts'
import { app, trackRgb } from './state.ts'

const HOUR = 36e5
/** Each hour is 3 px: a 2 px bar and a 1 px gap. */
const STEP = 3
const BAR_W = 2
/** Tallest bar (a full hour), px; bars stand on y = 13. */
const MAX_H = 13
const BASELINE: Rgb = [40, 42, 48]

export interface DayBars {
  /** Changes whenever the picture changes. */
  key: string
  /** No work recorded today. */
  empty: boolean
  els: () => DisplayElement[]
}

function dayStart(now: number): number {
  const reset = app.settings.dayReset * 6e4
  const d = new Date(now - reset)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() + reset
}

export function dayBars(now: number): DayBars {
  const start = dayStart(now)
  const tracks = app.settings.tracks
  // ms worked per hour and track
  const perHour: number[][] = []
  for (let h = 0; h < 24; h++) perHour.push(tracks.map(() => 0))
  for (const [track, from, to] of app.day.blocks) {
    if (!tracks[track]) continue
    for (let h = Math.max(0, Math.floor((from - start) / HOUR)); h < 24; h++) {
      const a = Math.max(from, start + h * HOUR)
      const b = Math.min(to, start + (h + 1) * HOUR)
      if (b <= a) break
      perHour[h][track] += b - a
    }
  }
  const bars = perHour.map((ms) => {
    let top = 0
    for (let t = 1; t < ms.length; t++) if (ms[t] > ms[top]) top = t
    const total = ms.reduce((a, b) => a + b, 0)
    return { track: top, height: total > 0 ? Math.max(1, Math.round((MAX_H * Math.min(total, HOUR)) / HOUR)) : 0 }
  })
  const nowHour = Math.min(23, Math.max(0, Math.floor((now - start) / HOUR)))
  const key = 'db' + nowHour + ':' + bars.map((b) => (b.height ? b.track + '.' + b.height : '')).join(',')
  return {
    key,
    empty: bars.every((b) => !b.height),
    els: () => {
      const els: DisplayElement[] = [rect('dbl', 0, 15, 72, 1, BASELINE, 3)]
      bars.forEach((b, h) => {
        if (b.height) els.push(rect('h' + h, h * STEP, 14 - b.height, BAR_W, b.height, trackRgb(tracks[b.track]), 3))
      })
      // Where in the day we are now.
      els.push(rect('dbn', nowHour * STEP, 15, BAR_W, 1, scale(WHITE, 0.9), 4))
      return els
    },
  }
}
