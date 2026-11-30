// What is on screen: one function per view and timer state. A screen returns a key plus a builder; the frame is only
// built (and sent) when the key differs from the one on screen.

import { ERROR_RED, GOLD, GREEN, IDLE_GREY, mix, scale, skinFor, SUBTITLE_GREY, WHITE, type Rgb } from './color.ts'
import { streak } from './days.ts'
import {
  ANIM_DIR,
  bigText,
  clock,
  duration,
  pad2,
  rect,
  textLine,
  twoLines,
  type DisplayElement,
} from './elements.ts'
import { dayBars } from './daybars.ts'
import { burnText, fuseLayers, selectorPreload, timerDigits } from './fuse.ts'
import { overlays, type Overlay, type OverlayHue } from './overlays.ts'
import { APP_NAME, app, currentTrack, enabledTracks, trackRgb, ui, wrapIndex } from './state.ts'
import { countUp } from './transition.ts'

export interface Frame {
  key: string
  build: () => DisplayElement[]
}

/** One step of a carousel: shown for `dur` ms. */
interface Slide {
  key: string
  dur: number
  els: () => DisplayElement[]
}

const HINT: Rgb = [175, 180, 192]
const HINT_SUB: Rgb = [110, 112, 120]
const CLOCK_GREY: Rgb = [150, 155, 170]

const frame = (key: string, els: DisplayElement[] | (() => DisplayElement[])): Frame => ({
  key,
  build: typeof els === 'function' ? els : () => els,
})

const hueColor = (hue: OverlayHue): Rgb => (hue === 'green' ? GREEN : hue === 'track' ? trackRgb() : WHITE)

/** The slide of a carousel at `elapsed` ms, and its index. */
function slideAt(slides: Slide[], elapsed: number): [Slide, number] {
  const total = slides.reduce((a, s) => a + s.dur, 0)
  let t = ((elapsed % total) + total) % total
  let i = 0
  while (t >= slides[i].dur && i < slides.length - 1) {
    t -= slides[i].dur
    i++
  }
  return [slides[i], i]
}

/** The frame for this moment. */
export function currentFrame(now: number): Frame {
  if (ui.error) {
    return frame('err' + ui.error, [
      textLine('t1', `${APP_NAME} ERROR`, 'small', 0, ERROR_RED),
      textLine('t2', ui.error.toUpperCase(), 'small', 8, WHITE),
    ])
  }
  if (ui.asleep) return frame('sleep', [])

  const top = overlays[0]
  if (top) {
    if (!top.t0) top.t0 = now
    if (now - top.t0 > top.dur) {
      overlays.shift()
      return currentFrame(now)
    }
    return frame('ov' + top.id, () => overlayEls(top))
  }
  if (ui.view === 'select') return selectorFrame()
  if (ui.view === 'stats') return statsFrame()
  return mainFrame(now)
}

function overlayEls(o: Overlay): DisplayElement[] {
  if (o.type === 'left') {
    const t = app.settings.tracks[o.track]
    const color = trackRgb(t)
    const worked = app.day.t[t.idx] || 0
    if (t.goal > 0) {
      const left = t.goal * 60 - worked
      return twoLines(duration(Math.abs(left)), left > 0 ? t.name + ' LEFT' : t.name + ' OVER GOAL', color)
    }
    return twoLines(duration(worked), t.name + ' TODAY', color)
  }
  if (o.type === 'goal') {
    const t = app.settings.tracks[o.track]
    return twoLines('GOAL.', t ? t.name : '', GOLD)
  }
  if (o.type === 'reset') {
    return [textLine('t1', o.top, 'normal', -1, WHITE), textLine('t2', o.bottom, 'small', 8, SUBTITLE_GREY)]
  }
  return twoLines(o.top, o.bottom, hueColor(o.hue))
}

const timing = (): boolean => {
  const s = app.run.state
  return s === 'run' || s === 'pause' || s === 'break'
}

/** Dots under the selector: one per enabled track, the highlighted one white. */
function trackDots(tracks: ReturnType<typeof enabledTracks>, highlighted: number): DisplayElement[] {
  const n = tracks.length
  const x0 = Math.round((72 - (n * 4 - 2)) / 2)
  const els: DisplayElement[] = []
  for (let j = 0; j < n; j++) {
    els.push(rect('d' + j, x0 + j * 4, 14, 2, 1, j === highlighted ? WHITE : scale(trackRgb(tracks[j]), 0.45), 5))
  }
  return els
}

/** Track selector: the name over a gradient in the track colour; the timer's fuse holds still behind it. */
function selectorFrame(): Frame {
  const tracks = enabledTracks()
  const i = wrapIndex(ui.selIndex, tracks.length)
  const t = tracks[i]
  const color = trackRgb(t)
  return frame('sel' + ui.selIndex + '|0', () => {
    const name = bigText('t1', t.name, color)
    name.z_index = 5
    const els: DisplayElement[] = [
      { id: 'sb', type: 'animation', path: ANIM_DIR + 'sb.anim', x: 0, y: 0, section: skinFor(color), loop: true, z_index: 3 },
      name,
    ]
    return els.concat(timing() ? fuseLayers().els : [], trackDots(tracks, i))
  })
}

/** Statistics, turned with the wheel: today in total, each track, the streak. */
function statsFrame(): Frame {
  const day = app.day
  const pages: Array<{ key: string; els: () => DisplayElement[] }> = []
  const total = day.t.reduce((a, b) => a + b, 0)
  pages.push({ key: 'tot' + duration(total), els: () => twoLines(duration(total), 'TODAY, ALL TRACKS', WHITE) })
  for (const t of enabledTracks()) {
    const worked = day.t[t.idx]
    const goal = t.goal * 60
    pages.push({
      key: 'tr' + t.idx + duration(worked),
      els: () => twoLines(duration(worked), goal ? `${t.name} ${Math.round((100 * worked) / goal)}%` : t.name, trackRgb(t)),
    })
  }
  const days = streak()
  pages.push({ key: 'sk' + days, els: () => twoLines(`${days}D`, days === 1 ? 'DAY STREAK' : 'STREAK', GOLD) })
  const i = wrapIndex(ui.statsIndex, pages.length)
  return frame('st' + i + pages[i].key, pages[i].els)
}

/** The main screen: a carousel of slides per timer state, over the fuse while a timer runs. */
function mainFrame(now: number): Frame {
  const run = app.run
  const s = app.settings
  const t = currentTrack()
  const color = trackRgb()
  const elapsed = now - ui.carouselStart

  const fuse = timing() ? fuseLayers() : { els: [], seam: -1 }
  const under = timing() ? fuse.els.concat([selectorPreload()]) : []
  const underKey = under.map((e) => (e.type === 'animation' ? e.path + e.x + e.section : '')).join()
  const carousel = (prefix: string, slides: Slide[]): Frame => {
    const [slide, i] = slideAt(slides, elapsed)
    return frame(prefix + i + ':' + slide.key + underKey, () => burnText(slide.els(), fuse.seam).concat(under))
  }

  switch (run.state) {
    case 'idle': {
      const tracks = enabledTracks()
      const shown = tracks.find((x) => x.idx === run.track) || tracks[0]
      if (s.standby === 'clock') {
        const d = new Date()
        const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
        return frame('c' + hm, [bigText('t1', hm, CLOCK_GREY)])
      }
      const slides: Slide[] = [
        { key: 'i' + shown.name, dur: 2400, els: () => [bigText('t1', shown.name, IDLE_GREY)] },
        { key: 'go', dur: 2400, els: () => [bigText('t1', 'START?', IDLE_GREY)] },
      ]
      // "Day in bars": today's work, hour by hour.
      const bars = dayBars(now)
      if (!bars.empty) slides.push({ key: bars.key, dur: 4000, els: bars.els })
      const today = app.day.t.reduce((a, b) => a + b, 0)
      if (today > 60) slides.push({ key: 'tt' + duration(today), dur: 2400, els: () => twoLines(duration(today), 'TODAY', IDLE_GREY) })
      slides.push(
        {
          key: 'hint',
          dur: 2600,
          els: () => twoLines('START = GO', tracks.length > 1 ? 'TURN = TRACK' : 'LONG OK = STATS', HINT, HINT_SUB),
        },
        { key: 'hint2', dur: 2600, els: () => twoLines('HOLD START', 'RESET TRACK', HINT, HINT_SUB) },
      )
      return carousel('idle', slides)
    }
    case 'run': {
      const open = !run.phaseEnd
      const left = open ? -1 : Math.max(0, (run.phaseEnd - now) / 1e3)
      const len = run.phaseLen / 1e3 || 1
      const shown = open ? (now - run.openStart) / 1e3 : countUp(left)
      const slides: Slide[] = [
        { key: 't' + clock(shown), dur: s.timerSec * 1e3, els: () => timerDigits(clock(shown), color, open ? -1 : left / len) },
      ]
      // The last 10 seconds: only the timer.
      if (!open && left <= 10) return carousel('run' + run.seq + ':', slides)
      slides.push({ key: 'n' + t.name, dur: 3e3, els: () => [bigText('t1', t.name, color)] })
      const worked = app.day.t[t.idx]
      if (t.goal > 0) {
        const toGoal = t.goal * 60 - worked
        slides.push({
          key: 'g' + duration(Math.abs(toGoal)),
          dur: 3e3,
          els: () => twoLines(duration(Math.abs(toGoal)), toGoal > 0 ? 'TRACK LEFT' : 'OVER GOAL', scale(color, 0.85)),
        })
      } else {
        slides.push({ key: 'd' + duration(worked), dur: 3e3, els: () => twoLines(duration(worked), 'TODAY', scale(color, 0.85)) })
      }
      if (t.mode === 'pomodoro') {
        const session = (app.day.n[t.idx] || 0) + 1
        slides.push({ key: 's' + session, dur: 3e3, els: () => twoLines(String(session), 'SESSIONS', color) })
      } else if (t.mode === 'deep') {
        slides.push({ key: 'deep', dur: 3e3, els: () => twoLines('DEEP', 'NO DISTRACTIONS', color) })
      }
      return carousel('run' + run.seq + ':', slides)
    }
    case 'pause': {
      const left = run.phaseLeft / 1e3
      return carousel('pause', [
        { key: 'p' + clock(left), dur: 4e3, els: () => timerDigits(clock(left), IDLE_GREY, -2) },
        { key: 'pz', dur: 2400, els: () => [bigText('t1', 'PAUSE', IDLE_GREY)] },
      ])
    }
    case 'break': {
      const left = countUp(Math.max(0, (run.phaseEnd - now) / 1e3))
      const len = run.phaseLen / 1e3 || 1
      const breakColor = mix(GREEN, WHITE, 0.2)
      const slides: Slide[] = [{ key: 'b' + clock(left), dur: 6e3, els: () => timerDigits(clock(left), breakColor, left / len) }]
      if (left > 10) {
        const label =
          t.mode === 'pomodoro' && !run.isHealth
            ? run.phaseLen >= s.fm.long * 6e4 && s.fm.long > s.fm.short
              ? 'LONG BREAK'
              : 'SHORT BREAK'
            : 'BREAK.'
        slides.push({ key: 'q', dur: 2800, els: () => twoLines(label, 'REST.', GREEN) })
      }
      return carousel('brk' + run.seq + (run.isHealth ? 'h' : ''), slides)
    }
    case 'ready':
      return carousel('ready', [
        { key: 'go', dur: 2600, els: () => [bigText('t1', 'GO?', color)] },
        { key: 'nm', dur: 2e3, els: () => [bigText('t1', t.name, color)] },
      ])
  }
  return frame('none', [])
}
