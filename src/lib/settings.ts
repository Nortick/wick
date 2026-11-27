// App settings: the values the user sets on the phone or the web (schema in appmeta/settings.json).

export type TrackMode = 'open' | 'deep' | 'pomodoro'

export interface Track {
  idx: number
  on: boolean
  name: string
  /** `#RRGGBB` */
  color: string
  mode: TrackMode
  /** Countdown length, minutes. */
  focus: number
  /** Daily goal, minutes (0 = none). */
  goal: number
  autoOn: boolean
  /** `HH:MM` */
  autoTime: string
  /** Sunday first, as Date.getDay(). */
  autoDays: boolean[]
}

export interface Settings {
  tracks: Track[]
  /** How long the timer stays on screen before the carousel moves on, seconds. */
  timerSec: number
  standby: string
  /** Screen off after this many idle minutes (0 = never). */
  sleepMin: number
  fuse: boolean
  hbOn: boolean
  hbEvery: number
  hbLen: number
  /** Minute of the day a new day starts. */
  dayReset: number
  stGoal: boolean
  sndPhase: boolean
  sndTick: boolean
  sndGoal: boolean
  sndQuiet: boolean
  /** The shared Focus mode: minutes of work, short and long break, long break after every N sessions, auto start. */
  fm: { work: number; short: number; long: number; every: number; auto: boolean }
}

type Values = Record<string, unknown>

/** Built-in tracks: name, colour, mode, daily goal in minutes, on by default. */
const DEFAULT_TRACKS: ReadonlyArray<readonly [string, string, TrackMode, number, boolean]> = [
  ['WORK', '#FF4A3E', 'pomodoro', 480, true],
  ['SIDE', '#3C7DFF', 'pomodoro', 240, true],
  ['LEARN', '#FFB030', 'deep', 60, false],
]

/** Settings come as nested groups whose leaves may be `{ value }` wrappers; this flattens them to key → value. */
function flatten(src: Values, out: Values): Values {
  for (const key of Object.keys(src)) {
    const v = src[key]
    if (v && typeof v === 'object' && !Array.isArray(v) && !('lat' in v)) {
      const obj = v as Values
      if ('value' in obj && Object.keys(obj).length <= 2) out[key] = obj.value
      else flatten(obj, out)
    } else out[key] = v
  }
  return out
}

/** Days of the week an auto start runs on, Sunday first. */
const autoDays = (choice: string): boolean[] =>
  [0, 1, 2, 3, 4, 5, 6].map((d) =>
    choice === 'all'
      ? true
      : choice === 'weekdays'
        ? d >= 1 && d <= 5
        : choice === 'monsat'
          ? d >= 1
          : choice === 'weekend'
            ? d === 0 || d === 6
            : false,
  )

/** Raw values → settings, with a default for anything missing or of the wrong type. */
export function parseSettings(raw: Values | null): Settings {
  const v = flatten(raw ?? {}, {})
  const num = (k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d)
  const str = (k: string, d: string) => (typeof v[k] === 'string' && v[k] !== '' ? (v[k] as string) : d)
  const bool = (k: string, d: boolean) => (typeof v[k] === 'boolean' ? (v[k] as boolean) : d)

  const tracks = DEFAULT_TRACKS.map(([name, color, mode, goalMin, onByDefault], idx): Track => {
    const p = `t${idx + 1}_`
    const chosen = str(p + 'mode', onByDefault ? mode : 'off')
    const m = (chosen === 'off' ? mode : chosen) as TrackMode
    const days = str(p + 'auto_days', 'off')
    return {
      idx,
      on: chosen !== 'off',
      name:
        str(p + 'name', name)
          .toUpperCase()
          .replace(/[^A-Z0-9 ]/g, '')
          .slice(0, 6) || name,
      color: str(p + 'color', color).slice(0, 7),
      mode: m,
      focus: num(p + 'focus', m === 'deep' ? 90 : 25),
      goal: num(p + 'goal_h', goalMin / 60) * 60,
      autoOn: days !== 'off',
      autoTime: str(p + 'auto_time', '09:00'),
      autoDays: autoDays(days),
    }
  })
  if (!tracks.some((t) => t.on)) tracks[0].on = true

  const [resetH, resetM] = str('day_reset_t', '04:00')
    .split(':')
    .map((s) => parseInt(s, 10) || 0)

  return {
    tracks,
    timerSec: Math.max(3, num('carousel_s', 6)),
    standby: str('standby', 'bars'),
    sleepMin: num('sleep_min', 30),
    fuse: bool('fuse_glow', true),
    hbOn: bool('hb_on', true),
    hbEvery: num('hb_every', 120),
    hbLen: num('hb_len', 10),
    dayReset: resetH * 60 + resetM,
    stGoal: bool('st_goal', true),
    sndPhase: bool('snd_phase', true),
    sndTick: bool('snd_tick', false),
    sndGoal: bool('snd_goal', true),
    sndQuiet: bool('snd_quiet', true),
    fm: {
      work: Math.max(1, num('fm_work', 25)),
      short: Math.max(1, num('fm_short', 5)),
      long: Math.max(1, num('fm_long', 15)),
      every: Math.max(2, num('fm_every', 4)),
      auto: bool('fm_auto', false),
    },
  }
}
