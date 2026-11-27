// Schedules the per-second tick on the timer's own second boundary, so the digits change right on time.

import { app } from './state.ts'

let timer: ReturnType<typeof setTimeout> | undefined
let stopped = false
let onTick: () => void = () => undefined

export function startTicker(fn: () => void): void {
  onTick = fn
  schedule()
}

function schedule(): void {
  if (stopped) return
  const run = app.run
  const now = Date.now()
  let wait = 1000 - (now % 1000)
  if ((run.state === 'run' || run.state === 'break') && run.phaseEnd) wait = (((run.phaseEnd - now) % 1000) + 1000) % 1000
  else if (run.state === 'run' && run.openStart) wait = 1000 - ((((now - run.openStart) % 1000) + 1000) % 1000)
  if (wait < 40) wait += 1000
  timer = setTimeout(() => {
    timer = undefined
    onTick()
    schedule()
  }, wait + 10)
}

/** Re-aligns the tick after the timer started, paused or resumed. */
export function restartTick(): void {
  if (!timer) return
  clearTimeout(timer)
  timer = undefined
  schedule()
}

export function stopTicker(): void {
  if (timer) clearTimeout(timer)
  timer = undefined
  stopped = true
}
