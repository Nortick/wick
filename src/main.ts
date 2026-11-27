// WICK: a focus timer for BUSY Bar with tracks, a shared focus mode and a fuse that burns down.

import { request } from './lib/api.ts'
import { rollDay, saveNow, scheduleSave } from './lib/days.ts'
import { requestFrame } from './lib/display.ts'
import { cancelHold, onInput, onQuit } from './lib/input.ts'
import { parseSettings } from './lib/settings.ts'
import { APP_ID, APP_NAME, app, ui } from './lib/state.ts'
import { startTicker, stopTicker } from './lib/ticker.ts'
import { catchUp, tick } from './lib/timer.ts'

/** Settings are read again every minute, so changes on the phone show up without a restart. */
const SETTINGS_POLL_MS = 6e4

/** Runs `fn`; a crash shows on screen (and stays there) instead of killing the app silently. */
function guard(tag: string, fn: () => void): void {
  try {
    fn()
  } catch (e) {
    ui.error = tag + ' ' + (e instanceof Error ? e.message : String(e))
    console.error(`${APP_NAME}: ${ui.error}`)
    void requestFrame()
  }
}

async function readSettings(): Promise<Record<string, unknown> | null> {
  if (typeof Settings !== 'undefined' && Settings) {
    try {
      const r = await Settings.load()
      const values = (r as { values?: Record<string, unknown> }).values ?? (r as Record<string, unknown>)
      if (values && Object.keys(values).length) return values
    } catch {
      // fall back to the HTTP API
    }
  }
  try {
    const r = (await request('GET', 'apps/settings?app_id=' + encodeURIComponent(APP_ID))) as { values?: Record<string, unknown> }
    return r && r.values ? r.values : null
  } catch (e) {
    console.error(`${APP_NAME}: settings ${e instanceof Error ? e.message : String(e)}`)
    return null
  }
}

async function loadSettings(): Promise<void> {
  const values = await readSettings()
  if (values) app.settings = parseSettings(values)
}

function main(): void {
  let settingsPoll: ReturnType<typeof setInterval> | undefined
  let unbind: BusyUnbind | undefined = listen('input', (e) => guard('IN', () => onInput(e, guard)))

  onQuit(() => {
    ui.quitting = true
    scheduleSave()
    void requestFrame()
    // Leave time for the screen to clear, then release everything; the app ends when nothing is left.
    setTimeout(() => {
      saveNow()
      stopTicker()
      cancelHold()
      if (settingsPoll) clearInterval(settingsPoll)
      const u = unbind
      unbind = undefined
      if (u) setTimeout(u, 0)
    }, 300)
  })

  startTicker(() => guard('TK', tick))
  loadSettings()
    .catch(() => undefined)
    .finally(() => {
      rollDay()
      catchUp()
      void requestFrame()
    })
  settingsPoll = setInterval(() => {
    loadSettings().catch(() => undefined)
  }, SETTINGS_POLL_MS)
}

main()
