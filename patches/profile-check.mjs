import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// CI 在安装 Electron 依赖前运行。只加载官方 profile 读写函数和打过补丁的 Desktop 初始化逻辑。
function loadProfileCode(source, sandbox) {
  const code = [
    join(source, 'packages/util/official-bundles/src/bundles.ts'),
    join(source, 'packages/boot/app-boot/src/profile.ts'),
    join(source, 'packages/boot/app-boot/src/profile-plugins.ts'),
    join(sandbox, 'apps/desktop/src/project-manager.ts'),
  ].map(file => stripTypeScriptTypes(readFileSync(file, 'utf8'), { mode: 'transform' })
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')
  const { DESKTOP_HOST_PACKAGE } = runInNewContext(
    stripTypeScriptTypes(readFileSync(join(sandbox, 'apps/desktop/src/core-package-set.ts'), 'utf8'))
      .replace(/^import .*$/gm, '').replace(/^export /gm, '') + '\n;({ DESKTOP_HOST_PACKAGE })',
  )
  return runInNewContext(code + '\n;({ createPluginProfile, OPTIONAL_BUNDLES })', {
    DESKTOP_HOST_PACKAGE, basename, join, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync,
  })
}

export async function verifyDesktopProfiles(source, sandbox, pluginVersion) {
  const { createPluginProfile, OPTIONAL_BUNDLES } = loadProfileCode(source, sandbox)
  const web = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
  const desktop = [...web, '@deepseek-ai/dsh-desktop-host']
  const connectors = '@deepseek-ai/dsh-client-ui-connectors'
  const market = '@deepseek-ai/dsh-experimental-plugin-market-bundle'
  const own = 'owndsh-plugin'
  const read = dir => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const write = (dir, data) => writeFileSync(join(dir, 'package.json'), JSON.stringify(data))

  await test('new Desktop profiles enable native Connectors, Discover and OwnDsh on top of Desktop', () => {
    assert.ok(OPTIONAL_BUNDLES.includes(market))
    assert.ok(read(join(sandbox, 'apps/cli')).dependencies[market])
    assert.ok(OPTIONAL_BUNDLES.includes(connectors))
    assert.ok(read(join(sandbox, 'apps/cli')).dependencies[connectors])
    const dir = join(sandbox, 'fresh')
    createPluginProfile(dir)
    assert.deepEqual(read(dir).dsh.profile.bundles, [...desktop, connectors, market, own])
    assert.deepEqual(read(dir).dependencies, {})
    write(dir, { dsh: { profile: { bundles: [...desktop, own] } } })
    createPluginProfile(dir)
    assert.deepEqual(read(dir).dsh.profile.bundles, [...desktop, own])
  })

  await test('legacy Desktop profiles migrate once while preserving existing choices and custom bundles', () => {
    for (const [name, before, after] of [
      ['upgrade', [own, 'custom'], [connectors, market, own, 'custom']],
      ['enabled', ['custom', connectors, own], [market, 'custom', connectors, own]],
      ['market', [market, own, 'custom'], [connectors, market, own, 'custom']],
      ['removed', ['custom'], ['custom']],
    ]) {
      const dir = join(sandbox, name)
      mkdirSync(dir)
      const installed = join(dir, 'node_modules', own)
      mkdirSync(installed, { recursive: true })
      write(installed, { version: '0.1.0-beta.23' })
      const spec = name === 'upgrade' ? '0.1.0-beta.23' : 'file:../custom'
      write(dir, { dependencies: { [own]: spec }, dsh: { profile: { bundles: [...web, ...before] } } })
      createPluginProfile(dir)
      createPluginProfile(dir)
      assert.deepEqual(read(dir).dsh.profile.bundles, [...desktop, ...after])
      assert.equal(read(dir).dependencies[own], name === 'upgrade' ? pluginVersion : spec)
      assert.equal(existsSync(installed), name !== 'upgrade')
    }
  })
}
