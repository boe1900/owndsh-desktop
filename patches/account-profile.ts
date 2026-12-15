import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { DesktopHostChannel } from './host-process.ts'

interface Selection {
  key: string
  origin: string
}

function selection(value: unknown): Selection | undefined {
  if (!value || typeof value !== 'object' || !('key' in value) || !('origin' in value)) return
  const { key, origin } = value
  if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key) || typeof origin !== 'string') return
  const url = URL.parse(origin)
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.origin !== origin) return
  return { key, origin }
}

/** Read only a routing hint. The Host must independently confirm its account before Web boot. */
export function accountProfile(base: string, userData: string, relaunch: () => void) {
  const root = resolve(base)
  const directory = join(root, 'enterprise', 'accounts')
  const pointer = join(directory, 'active.json')
  let active: Selection | undefined
  try {
    active = selection(JSON.parse(readFileSync(pointer, 'utf8')))
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const key = active?.key ?? 'login'
  const home = join(directory, key)
  const sessionData = join(userData, 'accounts', key)
  mkdirSync(home, { recursive: true, mode: 0o700 })
  mkdirSync(sessionData, { recursive: true, mode: 0o700 })
  let switching = false
  let verified = !active
  let ready = Promise.withResolvers<void>()

  function switchTo(next: Selection | null): void {
    if (switching) return
    if (next) {
      const temp = join(directory, randomUUID() + '.tmp')
      try {
        writeFileSync(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 })
        renameSync(temp, pointer)
      } finally {
        rmSync(temp, { force: true })
      }
    } else {
      rmSync(pointer, { force: true })
    }
    switching = true
    verified = false
    relaunch()
  }

  const channel: DesktopHostChannel = {
    attach(_child, host) {
      verified = !active
      ready = Promise.withResolvers<void>()
      return message => {
        if (typeof message !== 'object' || !message || !('type' in message)
          || message.type !== 'owndsh-account-profile') return false
        if (host.stopping() || switching) return true
        const target = 'selection' in message ? message.selection : undefined
        const next = selection(target)
        try {
          if (active && target === null) switchTo(null)
          else if (!active && next) switchTo(next)
          else if (active && next?.key === active.key && next.origin === active.origin) {
            verified = true
            ready.resolve()
          } else host.fail(new Error('Invalid OwnDsh profile transition'))
        } catch (error) {
          host.fail(error instanceof Error ? error : new Error('Could not switch OwnDsh profiles'))
        }
        return true
      }
    },
  }

  return {
    home, sessionData, channel,
    environment: {
      DSH_HOME: home,
      DSH_OWNDSH_ROOT: root,
      DSH_OWNDSH_PROFILE: key,
      DSH_OWNDSH_ORIGIN: active?.origin ?? '',
    },
    get unlocked() { return verified && !switching },
    async beforeBoot() {
      if (verified || switching) return
      // Don't expose cached conversations on a stale, offline or unrecognised installation.
      const timer = setTimeout(() => { if (!verified) switchTo(null) }, 30_000)
      try { await ready.promise } finally { clearTimeout(timer) }
    },
  }
}
