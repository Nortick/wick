// Everything the app remembers, in one place. Day and run state survive restarts through localStorage.

import { hexToRgb, type Rgb } from './color.ts'
import { parseSettings, type Settings, type Track } from './settings.ts'

export const APP_ID = 'app.nortick.wick'
export const APP_NAME = 'WICK'

export type RunPhase = 'idle' | 'run' | 'pause' | 'break' | 'ready'

/** Today's numbers. `t`, `n` and `goalShown` are per track. */
export interface Day {
  key: string
  /** Seconds worked. */
  t: number[]
  /** Sessions finished. */
  n: number[]
  goalShown: boolean[]
  /** Stretches of work: [track, start ms, end ms]. */
  blocks: Array<[number, number, number]>
  /** Focus mode sessions finished today, all tracks; picks the long break. */
  fc?: number
}

export interface Run {
  state: RunPhase
  track: number
  /** Position in the track's phase sequence. */
  seq: number
  /** When the current countdown phase ends (0 for count up). */
  phaseEnd: number
  phaseLen: number
  /** Time left (or counted, for count up) when paused. */
  phaseLeft: number
  /** When count up started, shifted on resume. */
  openStart: number
  /** The state a pause returns to. */
  prev: 'run' | 'break'
  /** Seconds worked since the last health break. */
  hbAcc: number
  isHealth: boolean
  /** Time that was left of the phase a health break interrupted. */
  prevLeft: number
  /** Time to resume with after a health break ended in `ready`. */
  resumeLeft: number
  readyAt: number
  readyNag: number
  /** Day key of the last auto start, so it runs once a day. */
  autoDone: string
}

export interface History {
  days: Array<{ key: string; total: number; goalMet: boolean }>
}

export type View = 'main' | 'select' | 'stats'

export function load<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key)
    return s ? (JSON.parse(s) as T) : fallback
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.error(`${APP_NAME}: save ${key} ${String(e)}`)
  }
}

export const newDay = (key: string): Day => ({ key, t: [0, 0, 0], n: [0, 0, 0], goalShown: [false, false, false], blocks: [] })

const IDLE_RUN: Run = {
  state: 'idle',
  track: 0,
  seq: 0,
  phaseEnd: 0,
  phaseLen: 0,
  phaseLeft: 0,
  openStart: 0,
  prev: 'run',
  hbAcc: 0,
  isHealth: false,
  prevLeft: 0,
  resumeLeft: 0,
  readyAt: 0,
  readyNag: 0,
  autoDone: '',
}

const loadedDay = Object.assign(newDay(''), load<Partial<Day>>('day', {}))
if (!loadedDay.blocks) loadedDay.blocks = []
if (!loadedDay.n) loadedDay.n = [0, 0, 0]

export const app = {
  settings: parseSettings(null) as Settings,
  day: loadedDay,
  run: Object.assign({}, IDLE_RUN, load<Partial<Run>>('run', {})) as Run,
  history: load<History>('hist', { days: [] }),
}

export const ui = {
  view: 'main' as View,
  /** Highlighted entry in the track selector. */
  selIndex: 0,
  /** The selector closes by itself at this time. */
  selUntil: 0,
  statsIndex: 0,
  statsUntil: 0,
  /** Last input, for the screen-off timer. */
  lastActivity: Date.now(),
  /** Screen is off (sleep); the next input only wakes it. */
  asleep: false,
  /** The app is quitting. */
  quitting: false,
  /** Start of the current carousel cycle. */
  carouselStart: Date.now(),
  /** LED colour to send with the next frame. */
  led: undefined as string | undefined,
  /** Set when an input arrived since the last frame: deleting stale elements waits for a calm frame. */
  inputAt: 0,
  /** A crash message; once set, it stays on screen. */
  error: '',
}

export const enabledTracks = (): Track[] => app.settings.tracks.filter((t) => t.on)
export const currentTrack = (): Track => app.settings.tracks[app.run.track] ?? app.settings.tracks[0]
export const trackRgb = (t: Track = currentTrack()): Rgb => hexToRgb(t.color)
/** Index into the enabled tracks, wrapped. */
export const wrapIndex = (i: number, n: number): number => ((i % n) + n) % n
