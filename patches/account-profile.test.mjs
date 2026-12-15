import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { accountProfile } from './account-profile.ts'

const alice = { key: 'a'.repeat(64), origin: 'https://example.org' }
const bob = { key: 'b'.repeat(64), origin: alice.origin }

function machine(t) {
  const root = mkdtempSync(join(tmpdir(), 'owndsh-profiles-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const pointer = join(root, 'enterprise', 'accounts', 'active.json')
  const launch = () => {
    const relaunch = t.mock.fn()
    const profile = accountProfile(root, join(root, 'userData'), relaunch)
    const receive = profile.channel.attach({}, { stopping: () => false, fail(error) { throw error } })
    const send = selection => receive({ type: 'owndsh-account-profile', selection })
    return { profile, send, receive, relaunch }
  }
  return { root, pointer, launch }
}

test('login → A → logout → B → logout → A isolates Host data and Chromium storage', async t => {
  const { root, pointer, launch } = machine(t)
  const homes = []
  for (const target of [alice, bob, alice]) {
    const login = launch()
    assert.equal(login.profile.environment.DSH_OWNDSH_PROFILE, 'login')
    assert.equal(login.receive({ type: 'ready' }), false)
    login.send({ ...target, ignored: 'not persisted' })
    login.send(target)
    assert.equal(login.relaunch.mock.callCount(), 1)
    assert.deepEqual(JSON.parse(readFileSync(pointer)), target)
    const account = launch()
    const { profile } = account
    assert.equal(profile.unlocked, false)
    const ready = profile.beforeBoot()
    account.send(target)
    await ready
    assert.equal(profile.unlocked, true)
    assert.equal(profile.home, join(root, 'enterprise', 'accounts', target.key))
    assert.equal(profile.environment.DSH_HOME, profile.home)
    assert.equal(profile.environment.DSH_OWNDSH_ROOT, root)
    homes.push([profile.home, profile.sessionData])
    account.send(null)
    assert.equal(profile.unlocked, false)
    assert.equal(account.relaunch.mock.callCount(), 1)
  }
  assert.deepEqual(homes[0], homes[2])
  assert.notEqual(homes[0][0], homes[1][0])
  assert.notEqual(homes[0][1], homes[1][1])
})

test('refuses stale or malformed selection without mounting old shared data', t => {
  const { pointer, launch } = machine(t)
  const login = launch()
  assert.throws(() => login.send({ ...alice, key: '../old' }), /Invalid/)
  login.send(alice)
  const account = launch()
  assert.throws(() => account.send(bob), /Invalid/)
  assert.equal(account.profile.unlocked, false)
  for (const text of ['{', JSON.stringify({ ...alice, origin: 'file:///tmp' }), JSON.stringify({ ...alice, key: '..' })]) {
    writeFileSync(pointer, text)
    assert.equal(launch().profile.home, login.profile.home)
  }
})
