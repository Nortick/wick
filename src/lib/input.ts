// Buttons.
//
//   Start          start / pause / resume; in a break: end the break
//   Start, hold    RESET TRACK? (OK confirms, anything else cancels)
//   OK, long       skip the phase; idle: statistics
//   Wheel          track selector (Start or OK picks)
//   Back           idle: exit; paused or waiting: stop; running: twice to stop

import { scheduleSave } from './days.ts'
import { requestFrame } from './display.ts'
import { overlays, removeOverlays, showOverlay } from './overlays.ts'
import { app, enabledTracks, ui, wrapIndex, type Run } from './state.ts'
import {
  resetTrackDay,
  resumeFromReady,
  skipBreak,
  skipPhase,
  startTrack,
  stop,
  switchTrack,
  togglePause,
} from './timer.ts'

type Key = 'start' | 'ok' | 'back' | 'wheel'
type Kind = 'short' | 'long'

const SELECT_TIMEOUT = 8e3
const STATS_TIMEOUT = 3e4
/** Hold Start this long for RESET TRACK? */
const HOLD_MS = 1200
/** A Start release after this long counts as a long press. */
const LONG_MS = 600
/** Back twice within this time stops the timer. */
const BACK_TWICE_MS = 2500

let quit: () => void = () => undefined

/** What to run when Back exits the app. */
export function onQuit(fn: () => void): void {
  quit = fn
}

function openSelector(delta: number): void {
  const tracks = enabledTracks()
  ui.view = 'select'
  const i = tracks.findIndex((t) => t.idx === app.run.track)
  ui.selIndex = i < 0 ? 0 : i
  ui.selUntil = Date.now() + SELECT_TIMEOUT
  if (delta) moveSelector(delta)
}

function moveSelector(delta: number): void {
  const n = enabledTracks().length
  ui.selIndex = (ui.selIndex + delta + n) % n
  ui.selUntil = Date.now() + SELECT_TIMEOUT
}

function openStats(): void {
  ui.view = 'stats'
  ui.statsIndex = 0
  ui.statsUntil = Date.now() + STATS_TIMEOUT
}

const selectedTrack = () => {
  const tracks = enabledTracks()
  return tracks[wrapIndex(ui.selIndex, tracks.length)]
}

let lastBack = 0

/** One button action, after Start presses were sorted into short, long and hold. */
function handle(key: Key, kind: Kind, delta = 0): void {
  const run = app.run
  ui.lastActivity = Date.now()
  if (ui.quitting) return
  if (ui.asleep) {
    ui.asleep = false
    return
  }

  // A message on screen: the reset question takes OK; anything else (but the wheel, a long press,
  // or Back while "BACK AGAIN" asks for a second Back) just dismisses it.
  const top = overlays[0]
  if (top && top.type === 'reset' && key !== 'wheel') {
    overlays.shift()
    if (key === 'ok' && kind !== 'long') {
      resetTrackDay(top.track)
      ui.view = 'main'
    }
    return
  }
  if (top && key !== 'wheel' && kind !== 'long' && !(key === 'back' && top.top === 'BACK AGAIN')) {
    overlays.shift()
    return
  }

  if (ui.view === 'select') {
    if (delta) return moveSelector(delta)
    if (key === 'ok' && kind === 'long') return openStats()
    if (key === 'back') {
      ui.view = 'main'
      return
    }
    const t = selectedTrack()
    ui.view = 'main'
    if (run.state === 'idle' || t.idx !== run.track) switchTrack(t.idx)
    return
  }

  if (ui.view === 'stats') {
    if (delta) {
      const pages = enabledTracks().length + 2
      ui.statsIndex = (ui.statsIndex + delta + pages) % pages
      ui.statsUntil = Date.now() + STATS_TIMEOUT
      return
    }
    ui.view = 'main'
    return
  }

  if (delta) {
    if (enabledTracks().length > 1) openSelector(delta)
    return
  }
  if (kind === 'long') {
    if (key === 'ok') run.state === 'idle' ? openStats() : skipPhase()
    return
  }
  if (key === 'back') {
    if (run.state === 'idle') quit()
    else if (run.state === 'pause' || run.state === 'ready' || Date.now() - lastBack < BACK_TWICE_MS) {
      lastBack = 0
      removeOverlays((o) => o.top === 'BACK AGAIN')
      stop()
    } else {
      lastBack = Date.now()
      showOverlay({ top: 'BACK AGAIN', bottom: 'TO STOP', dur: 2500 })
    }
    return
  }
  if (key === 'ok') return

  // Start, short.
  if (run.state === 'idle') {
    const tracks = enabledTracks()
    startTrack(tracks.some((t) => t.idx === run.track) ? run.track : tracks[0].idx)
  } else if (run.state === 'ready') resumeFromReady()
  else if (run.state === 'break' && key === 'start') skipBreak()
  else togglePause()
}

// Start is handled on press, not release, so pause feels instant. A press that turns into a hold undoes that pause
// and asks RESET TRACK? instead.

let pressedAt = 0
let holdFired = false
let holdTimer: ReturnType<typeof setTimeout> | undefined
/** State before the pause a press made, to undo it when the press turns into a hold. */
let undoPause: { run: Run; carouselStart: number } | null = null

function startPressed(guard: (tag: string, fn: () => void) => void): void {
  if (pressedAt) return
  pressedAt = Date.now()
  holdFired = false
  undoPause = null
  const run = app.run
  if (ui.view === 'main' && !overlays[0] && !ui.asleep && !ui.quitting && (run.state === 'run' || run.state === 'pause')) {
    undoPause = { run: Object.assign({}, run), carouselStart: ui.carouselStart }
    ui.lastActivity = Date.now()
    togglePause()
    void requestFrame()
  }
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = setTimeout(() => guard('HD', startHeld), HOLD_MS)
}

function startHeld(): void {
  holdTimer = undefined
  if (!pressedAt || holdFired || ui.quitting) return
  holdFired = true
  ui.lastActivity = Date.now()
  if (ui.asleep) ui.asleep = false
  else {
    if (undoPause) {
      const u = undoPause
      undoPause = null
      Object.assign(app.run, u.run)
      ui.carouselStart = u.carouselStart
      scheduleSave()
    }
    if (overlays[0]) overlays.shift()
    const idx = ui.view === 'select' ? selectedTrack().idx : app.run.track
    const t = app.settings.tracks[idx]
    showOverlay({ type: 'reset', track: idx, top: 'RESET TRACK?', bottom: t.name + ': OK', dur: 3e3 }, true)
  }
  void requestFrame()
}

/** Drops a pending hold, when the app quits. */
export function cancelHold(): void {
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = undefined
}

function startReleased(): void {
  const at = pressedAt
  pressedAt = 0
  if (holdTimer) {
    clearTimeout(holdTimer)
    holdTimer = undefined
  }
  if (!at) return
  if (holdFired) {
    holdFired = false
    return
  }
  // The press already paused or resumed.
  if (undoPause) {
    undoPause = null
    return
  }
  handle('start', Date.now() - at >= LONG_MS ? 'long' : 'short')
  void requestFrame()
}

export function onInput(e: BusyInputEvent, guard: (tag: string, fn: () => void) => void): void {
  ui.inputAt = Date.now()
  if (e.key === 'start') {
    if (e.action === 'press') startPressed(guard)
    else if (e.action === 'release') startReleased()
    return
  }
  if (e.key === 'encoder') {
    const d = e.delta ? (e.delta > 0 ? 1 : -1) : e.action === 'clockwise' ? 1 : e.action === 'counterclockwise' ? -1 : 0
    if (d) handle('wheel', 'short', d)
    void requestFrame()
    return
  }
  if (e.key === 'ok') {
    if (e.action === 'short' || e.action === 'long') {
      handle('ok', e.action)
      void requestFrame()
    }
    return
  }
  if (e.action === 'press') {
    handle(e.key, 'short')
    void requestFrame()
  }
}
