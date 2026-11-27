// The BUSY Bar HTTP API, reached on localhost from the app itself.

const BASE = 'http://localhost/api/'

/** Rejects when `promise` takes longer than `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('timeout')), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

/** The API version the firmware asks for in `X-API-Sem-Ver`. */
async function fetchSemver(timeoutMs?: number): Promise<string> {
  const res = fetch(BASE + 'version')
  const v = (await (timeoutMs ? withTimeout(res, timeoutMs) : res).then((r) => r.json())) as { api_semver?: string }
  return (v && v.api_semver) || ''
}

// Fast path, used for drawing: never throws on a soft failure, gives up after a few in a row.

let fastSemver = ''
let fastFailures = 0

/**
 * Sends a request and resolves to whether it was accepted.
 * Network errors, timeouts and 401/403/404/405 count as soft failures (false); after three in a row the fast path stays off
 * and callers use `request` instead. Any other HTTP error throws.
 */
export async function tryRequest(method: string, path: string, body: unknown): Promise<boolean> {
  if (fastFailures >= 3 || typeof fetch != 'function') return false
  try {
    if (!fastSemver) {
      fastSemver = await fetchSemver(3000)
      if (!fastSemver) {
        fastFailures++
        return false
      }
    }
    const res = await withTimeout(
      fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-API-Sem-Ver': fastSemver },
        body: JSON.stringify(body),
      }),
      4000,
    )
    if (res.ok) {
      fastFailures = 0
      return true
    }
    let text = ''
    try {
      text = (await res.text()).slice(0, 160)
    } catch {
      // the status is enough
    }
    if (res.status === 405) fastSemver = ''
    if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 405) {
      fastFailures++
      return false
    }
    throw Error('HTTP ' + res.status + ' ' + text)
  } catch (e) {
    if (e instanceof Error && e.message.indexOf('HTTP ') === 0) throw e
    fastFailures++
    return false
  }
}

// Plain path: throws on any failure, returns the parsed body.

let semver = ''

export async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  if (!semver) {
    try {
      semver = await fetchSemver()
    } catch {
      // try without it
    }
  }
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-API-Sem-Ver': semver },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 405) semver = ''
  if (!res.ok) throw Error('HTTP ' + res.status)
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
