import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'
import { applyPatch } from './apply.mjs'

const FIXTURES = [
  ['entry.mjs', "export const value = 'before'\n"],
  ['entry-cli.mjs', "#!/usr/bin/env node\nexport const value = 'before'\n"],
  ['launcher', "#!/bin/sh\nset -eu\nprintf '%s\\n' before\n"],
  ['launcher.cmd', '@echo off\r\nsetlocal DisableDelayedExpansion\r\necho before\r\nexit /b 0\r\n'],
  ['command-path.ps1', "Write-Output 'before'\n"],
  ['.env.windows.example', 'APP_ID=before\n'],
]

async function fixture(t, file, body) {
  const root = await mkdtemp(join(tmpdir(), 'owndsh-patch-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, file)
  await writeFile(path, body)
  return { root, path }
}

for (const [file, body] of FIXTURES) {
  test(`${file} changes only the requested text across two patches`, async t => {
    const { root, path } = await fixture(t, file, body)
    await applyPatch(root, { file, replacements: [['before', 'middle']] })
    await applyPatch(root, { file, replacements: [['middle', 'done']] })
    const result = await readFile(path, 'utf8')
    assert.equal(result, body.replace('before', 'done'))
    if (file.endsWith('.mjs')) assert.equal((await import(pathToFileURL(path))).value, 'done')
    if (file.startsWith('.env')) assert.deepEqual(parseEnv(result), { APP_ID: 'done' })
  })
}

test('replacements are ordered and preserve literal dollar sequences', async t => {
  const file = 'example.txt'
  const { root, path } = await fixture(t, file, 'a|b|b')
  const literal = "$& $$ $' $`"
  await applyPatch(root, { file, replacements: [
    ['a', literal], ['b', 'next', 2], ['next', literal, 2],
  ] })
  assert.equal(await readFile(path, 'utf8'), [literal, literal, literal].join('|'))
})

for (const [label, replacement] of [
  ['missing', ['missing', 'x']],
  ['ambiguous', ['same', 'x']],
  ['count mismatch', ['same', 'x', 3]],
  ['empty', ['', 'x']],
]) {
  test(`${label} anchor leaves the file untouched`, async t => {
    const file = 'example.txt'
    const body = 'before same same'
    const { root, path } = await fixture(t, file, body)
    await assert.rejects(applyPatch(root, { file, replacements: [['before', 'after'], replacement] }), /example\.txt/)
    assert.equal(await readFile(path, 'utf8'), body)
  })
}

for (const [name, file, command, args, skip] of [
  ['Shell', 'launcher', '/bin/sh', ['launcher'], process.platform === 'win32'],
  ['Windows batch', 'launcher.cmd', process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', 'launcher.cmd'], process.platform !== 'win32'],
  ['PowerShell', 'command-path.ps1', 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'command-path.ps1'], process.platform !== 'win32'],
]) {
  test(`${name} executes the patched script`, { skip }, async t => {
    const body = FIXTURES.find(([name]) => name === file)[1]
    const { root } = await fixture(t, file, body)
    await applyPatch(root, { file, replacements: [['before', 'done']] })
    const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 10_000 })
    assert.ifError(result.error)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, '')
    assert.equal(result.stdout.replaceAll('\r\n', '\n'), 'done\n')
  })
}
