// The timer itself: phases of a track, start, pause, skip, stop, health breaks, the per-second tick.

import { toHex, scale } from './color.ts'
import { markWorked, rollDay, saveWorkedTime, scheduleSave } from './days.ts'
import { duration } from './elements.ts'
import { showOverlay, showTrackLeft, overlays } from './overlays.ts'
import { play, SOUNDS } from './sound.ts'
import { app, currentTrack, trackRgb, ui } from './state.ts'
import type { Track } from './settings.ts'
import { restartTick } from './ticker.ts'
import { startTransition } from './transition.ts'
import { requestFrame } from './display.ts'

const GREEN_LED = '#2DE178FF'
const MINUTE = 6e4

interface Phase {
  kind: 'open' | 'focus' | 'brk'
  /** Length, minutes. */
  min: number
}

/** The phases a track cycles through. */
function phasesOf(t: Track): Phase[] {
  if (t.mode === 'open') return [{ kind: 'open', min: 0 }]
  if (t.mode === 'deep') return [{ kind: 'focus', min: t.focus }]
  const fm = app.settings.fm
  const done = app.day.fc || 0
  return [
    { kind: 'focus', min: fm.work },
    { kind: 'brk', min: done > 0 && done % fm.every === 0 ? fm.long : fm.short },
  ]
}

export function currentPhase(): Phase {
  const phases = phasesOf(currentTrack())
  return phases[app.run.seq % phases.length]
}

const trackLed = (idx: number): string => (app.settings.tracks[idx] || currentTrack()).color + 'FF'

/** Starts a track from its first phase. */
export function startTrack(idx: number): void {
  const run = app.run
  ui.led = trackLed(idx)
  run.track = idx
  run.seq = 0
  run.isHealth = false
  if (run.state === 'idle') run.hbAcc = 0
  startPhase()
  showTrackLeft(idx)
  scheduleSave()
}

/**
 * Picks another track. A running countdown keeps going and its time counts for the new track;
 * otherwise (idle, waiting, count up on either side) the new track starts over.
 */
export function switchTrack(idx: number): void {
  const run = app.run
  const t = app.settings.tracks[idx]
  const timing = run.state !== 'idle' && run.state !== 'ready' && run.phaseEnd
  if (!timing || !t || t.mode === 'open' || currentTrack().mode === 'open') {
    startTrack(idx)
    return
  }
  run.track = idx
  ui.carouselStart = Date.now()
  showTrackLeft(idx)
  scheduleSave()
}

/** Starts the phase `seq` points at. */
export function startPhase(): void {
  const run = app.run
  const s = app.settings
  const phase = currentPhase()
  const now = Date.now()
  if (phase.kind === 'open') {
    run.state = 'run'
    run.phaseEnd = 0
    run.openStart = now
  } else if (phase.kind === 'focus') {
    run.state = 'run'
    run.phaseLen = phase.min * MINUTE
    run.phaseEnd = now + run.phaseLen
  } else {
    let min = phase.min
    // A break that falls due when a health break is due anyway becomes at least as long as the health break.
    if (s.hbOn && run.hbAcc >= s.hbEvery * 60) {
      min = Math.max(min, s.hbLen)
      run.hbAcc = 0
    }
    if (min <= 0) {
      run.seq++
      startPhase()
      return
    }
    run.state = 'break'
    run.phaseLen = min * MINUTE
    run.phaseEnd = now + run.phaseLen
  }
  ui.carouselStart = now
  restartTick()
}

/** Interrupts a long stretch of work with a health break; the work resumes where it was after it. */
function startHealthBreak(): void {
  startTransition(false)
  const run = app.run
  const now = Date.now()
  run.hbAcc = 0
  run.isHealth = true
  run.prevLeft = run.phaseEnd ? run.phaseEnd - now : 0
  run.state = 'break'
  run.phaseLen = app.settings.hbLen * MINUTE
  run.phaseEnd = now + run.phaseLen
  ui.carouselStart = now
  ui.led = GREEN_LED
  if (app.settings.sndPhase) play(SOUNDS.phase)
}

/** The current phase ran out. */
function endPhase(): void {
  startTransition(false)
  const run = app.run
  const s = app.settings
  const now = Date.now()
  if (run.state === 'run') {
    app.day.n[run.track] = (app.day.n[run.track] || 0) + 1
    const t = currentTrack()
    if (t.mode === 'deep') {
      run.state = 'idle'
      run.phaseEnd = 0
      run.seq = 0
      showOverlay({ top: 'DONE.', bottom: t.name + ' ' + duration(app.day.t[run.track] || 0), hue: 'green', dur: 4e3 })
    } else {
      if (t.mode === 'pomodoro') app.day.fc = (app.day.fc || 0) + 1
      run.seq++
      startPhase()
    }
    if (s.sndPhase) play(SOUNDS.phase)
    ui.led = GREEN_LED
  } else if (run.state === 'break') {
    if (run.isHealth && run.prevLeft) run.resumeLeft = run.prevLeft
    else if (!run.isHealth) run.seq++
    run.isHealth = false
    run.prevLeft = 0
    run.state = 'ready'
    run.phaseEnd = 0
    run.readyAt = now
    run.readyNag = 0
    ui.carouselStart = now
    if (s.sndPhase) play(SOUNDS.alarm)
    ui.led = currentTrack().color + 'FF'
    if (s.fm.auto && currentTrack().mode === 'pomodoro') resumeFromReady()
  }
  scheduleSave()
}

/** After a break: go on with the next phase, or with what a health break interrupted. */
export function resumeFromReady(): void {
  const run = app.run
  if (run.resumeLeft) {
    run.state = 'run'
    run.phaseEnd = Date.now() + run.resumeLeft
    run.resumeLeft = 0
    ui.carouselStart = Date.now()
  } else startPhase()
  scheduleSave()
}

export function togglePause(): void {
  const run = app.run
  const now = Date.now()
  ui.led = run.state === 'pause' ? trackLed(run.track) : toHex(scale(trackRgb(), 0.3))
  if (run.state === 'run' || run.state === 'break') {
    run.phaseLeft = run.phaseEnd ? run.phaseEnd - now : now - run.openStart
    run.prev = run.state
    run.state = 'pause'
  } else if (run.state === 'pause') {
    run.state = run.prev || 'run'
    if (run.phaseEnd) run.phaseEnd = now + run.phaseLeft
    else run.openStart = now - run.phaseLeft
  }
  ui.carouselStart = now
  restartTick()
  scheduleSave()
}

export function stop(): void {
  const run = app.run
  run.state = 'idle'
  run.phaseEnd = 0
  run.resumeLeft = 0
  showOverlay({ top: 'STOPPED.', bottom: `TODAY ${duration(app.day.t[run.track])}` })
  ui.carouselStart = Date.now()
  scheduleSave()
}

/** Ends a break early. */
export function skipBreak(): void {
  startTransition(false)
  const run = app.run
  if (run.state !== 'break') return
  if (run.isHealth) {
    run.isHealth = false
    if (run.prevLeft) {
      run.state = 'run'
      run.phaseEnd = Date.now() + run.prevLeft
      run.prevLeft = 0
      ui.carouselStart = Date.now()
      scheduleSave()
      return
    }
  } else run.seq++
  startPhase()
  scheduleSave()
}

/** Long OK: jump to the next phase (a countdown without breaks stops). */
export function skipPhase(): void {
  startTransition(true)
  const run = app.run
  if (run.state === 'pause') togglePause()
  if (run.state === 'break') skipBreak()
  else if (run.state === 'run' && run.phaseEnd) {
    if (currentTrack().mode === 'deep') stop()
    else {
      run.seq++
      startPhase()
      ui.led = GREEN_LED
      scheduleSave()
    }
  } else if (run.state === 'ready') resumeFromReady()
}

/** Clears today's time and sessions of one track; stops it if it is the one running. */
export function resetTrackDay(idx: number): void {
  const run = app.run
  const day = app.day
  const t = app.settings.tracks[idx]
  const sessions = day.n[idx] || 0
  if (run.track === idx && run.state !== 'idle') {
    run.state = 'idle'
    run.phaseEnd = 0
    run.resumeLeft = 0
    run.seq = 0
    ui.carouselStart = Date.now()
  }
  day.t[idx] = 0
  day.n[idx] = 0
  day.goalShown[idx] = false
  if (t && t.mode === 'pomodoro') day.fc = Math.max(0, (day.fc || 0) - sessions)
  day.blocks = day.blocks.filter((b) => b[0] !== idx)
  scheduleSave()
  showOverlay({ top: 'RESET.', bottom: (t ? t.name : '') + ' 0M TODAY', dur: 2500 })
}

// The tick.

let lastTick = Date.now()
/** Milliseconds not yet counted as worked seconds. */
let carry = 0
let lastMinute = -1

/** Runs about once a second, on the second of the running timer. */
export function tick(): void {
  const run = app.run
  const s = app.settings
  const now = Date.now()
  carry = Math.min(5e3, carry + (now - lastTick))
  const seconds = Math.floor(carry / 1e3)
  carry -= seconds * 1e3
  lastTick = now
  rollDay()

  if (run.state === 'run' && seconds > 0) countWork(seconds, now)

  if ((run.state === 'run' || run.state === 'break') && run.phaseEnd) {
    const left = Math.ceil((run.phaseEnd - now) / 1e3)
    if (s.sndTick && left >= 1 && left <= 3) play(SOUNDS.tick)
    if (now >= run.phaseEnd) endPhase()
  }

  if (run.state === 'ready' && now - run.readyAt > (run.readyNag + 1) * 5 * MINUTE) {
    run.readyNag++
    showOverlay({ top: 'HELLO?', bottom: `BREAK ENDED ${run.readyNag * 5}M AGO`, hue: 'track', dur: 3500 })
  }

  checkAutoStart(now)

  if (ui.view === 'select' && now > ui.selUntil) ui.view = 'main'
  if (ui.view === 'stats' && now > ui.statsUntil) ui.view = 'main'
  if (
    !ui.asleep &&
    run.state === 'idle' &&
    ui.view === 'main' &&
    !overlays.length &&
    s.sleepMin > 0 &&
    now - ui.lastActivity > s.sleepMin * MINUTE
  )
    ui.asleep = true
  saveWorkedTime(now)
  requestFrame()
}

function countWork(seconds: number, now: number): void {
  const run = app.run
  const s = app.settings
  const day = app.day
  const t = currentTrack()
  const idx = t.idx
  const before = day.t[idx]
  day.t[idx] += seconds
  run.hbAcc += seconds
  markWorked()

  // Extend the last block, or start a new one after a gap.
  const last = day.blocks[day.blocks.length - 1]
  if (last && last[0] === idx && now - seconds * 1e3 - last[2] < 5e3) last[2] = now
  else {
    day.blocks.push([idx, now - seconds * 1e3, now])
    if (day.blocks.length > 150) day.blocks.shift()
  }

  const goal = t.goal * 60
  if (goal > 0 && before < goal && day.t[idx] >= goal && !day.goalShown[idx]) {
    day.goalShown[idx] = true
    if (s.stGoal) {
      showOverlay({ type: 'goal', dur: 6200, track: idx })
      ui.led = '#FFB030FF'
    }
    if (s.sndGoal) play(SOUNDS.goal)
  }

  // Health break: only interrupts count up, or a countdown with more than 5 minutes left. Focus mode gets it in its next break.
  const phase = currentPhase()
  if (
    s.hbOn &&
    run.hbAcc >= s.hbEvery * 60 &&
    (phase.kind === 'open' || (t.mode === 'deep' && run.phaseEnd - now > 5 * MINUTE))
  )
    startHealthBreak()
}

/** Starts a track at its auto start time, once a day, when nothing runs. */
function checkAutoStart(nowMs: number): void {
  const now = new Date()
  const minute = now.getHours() * 60 + now.getMinutes()
  if (minute === lastMinute) return
  if (lastMinute >= 0) {
    const weekday = now.getDay()
    const t = app.settings.tracks.find((t) => {
      if (!t.on || !t.autoOn || !t.autoDays[weekday]) return false
      const [h, m] = t.autoTime.split(':').map((x) => parseInt(x, 10))
      return minute === h * 60 + m
    })
    const run = app.run
    if (t && run.state === 'idle' && run.autoDone !== app.day.key) {
      run.autoDone = app.day.key
      ui.asleep = false
      ui.lastActivity = nowMs
      startTrack(t.idx)
    }
  }
  lastMinute = minute
}

/** After a restart: catch up with a phase that ended while the app was closed. */
export function catchUp(): void {
  const run = app.run
  const now = Date.now()
  if ((run.state === 'run' || run.state === 'break') && run.phaseEnd && now >= run.phaseEnd) endPhase()
  if (run.state === 'ready') run.readyAt = Math.max(run.readyAt, now - 4 * MINUTE)
  ui.carouselStart = now
}
