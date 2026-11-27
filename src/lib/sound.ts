// Stock sounds of the Bar.

import { request } from './api.ts'
import { APP_ID, app } from './state.ts'

export const SOUNDS = {
  phase: 'busy/sounds/countdown_finish.snd',
  tick: 'busy/sounds/countdown_tick.snd',
  goal: 'busy/sounds/session_completed.snd',
  alarm: 'shared/sounds/calendar_event_starts.snd',
}

/** Sounds the firmware refused once; not tried again. */
const broken: Record<string, boolean> = {}

/** Quiet hours: 22:00 to 08:00, when the setting is on. */
function quietNow(): boolean {
  if (!app.settings.sndQuiet) return false
  const h = new Date().getHours()
  return h >= 22 || h < 8
}

export function play(path: string): void {
  if (quietNow() || broken[path]) return
  request('POST', 'audio/play', { application_name: APP_ID, stock_path: path }).then(undefined, () => {
    broken[path] = true
  })
}
