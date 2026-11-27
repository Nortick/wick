// Saving today's numbers, rolling over to a new day, streaks.

import { isDrawing } from './display.ts'
import { app, newDay, save } from './state.ts'

let savePending = false
/** Seconds were added since the last save; the tick saves them once a minute. */
let minutesDirty = false
let lastMinuteSave = Date.now()

/** Saves day and run state shortly, after the frame being sent (writing flash while drawing stalls the screen). */
export function scheduleSave(): void {
  savePending = true
  minutesDirty = false
  setTimeout(saveWhenIdle, 40)
}

function saveWhenIdle(): void {
  if (!savePending) return
  if (isDrawing()) {
    setTimeout(saveWhenIdle, 80)
    return
  }
  saveNow()
}

export function saveNow(): void {
  savePending = false
  save('day', app.day)
  save('run', app.run)
  minutesDirty = false
}

export function markWorked(): void {
  minutesDirty = true
}

/** Called every tick: worked seconds reach storage at most once a minute. */
export function saveWorkedTime(now: number): void {
  if (minutesDirty && now - lastMinuteSave > 6e4) {
    lastMinuteSave = now
    scheduleSave()
  }
}

/** The day a moment belongs to; a new day starts at the "new day" time from the settings, not at midnight. */
export function dayKey(now = Date.now()): string {
  const d = new Date(now - app.settings.dayReset * 6e4)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

const goalMetToday = (): boolean =>
  app.settings.tracks.some((t) => t.on && t.goal > 0 && app.day.t[t.idx] >= t.goal * 60)

/** Starts a new day when the day key changed; the old one goes into the 7-day history. */
export function rollDay(): void {
  const key = dayKey()
  if (app.day.key === key) return
  if (app.day.key) {
    const total = app.day.t.reduce((a, b) => a + b, 0)
    const h = app.history
    h.days.push({ key: app.day.key, total, goalMet: goalMetToday() })
    if (h.days.length > 7) h.days.shift()
    save('hist', h)
  }
  app.day = newDay(key)
  scheduleSave()
}

/** Days in a row with a goal met, today included once it is met. */
export function streak(): number {
  let n = 0
  for (let i = app.history.days.length - 1; i >= 0 && app.history.days[i].goalMet; i--) n++
  if (goalMetToday()) n++
  return n
}
