import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, cpSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { applyPatches } from './index.mjs'
import { checkoutOfficial } from '../build/checkout.mjs'
import { verifyWebBoot } from './web-boot-check.mjs'

const REPO_ROOT = resolve(import.meta.dirname, '..')

const lock = JSON.parse(readFileSync(join(REPO_ROOT, 'upstream.json'), 'utf8'))
const PLUGIN_VERSION = lock.pluginVersion
assert.match(lock.commit, /^[0-9a-f]{40}$/)
assert.match(PLUGIN_VERSION, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/)

// 未显式指定时自行检出官方源码，使 CI 与本地都能独立运行。
const SOURCE = process.env.OWNDSH_OFFICIAL_SOURCE ?? await checkoutOfficial()

assert.ok(existsSync(SOURCE), 'official checkout is missing')
assert.ok(existsSync(join(SOURCE, 'apps/desktop/src/main.ts')), 'official checkout is missing apps/desktop')

const official = JSON.parse(readFileSync(join(SOURCE, 'apps/desktop/package.json'), 'utf8'))
assert.equal(lock.tag, `dsh-v${official.version}`, 'Desktop version differs from the upstream tag')

// 干净副本：补丁不得污染探针 checkout。
const sandbox = mkdtempSync(join(tmpdir(), 'owndsh-patch-test-'))
cpSync(join(SOURCE, 'apps'), join(sandbox, 'apps'), { recursive: true })
mkdirSync(join(sandbox, 'packages', 'client'), { recursive: true })
for (const name of ['ui-settings-account', 'ui-brand-official']) {
  cpSync(join(SOURCE, 'packages', 'client', name),
    join(sandbox, 'packages', 'client', name), { recursive: true })
}

try {
  await applyPatches(sandbox, PLUGIN_VERSION)

  const main = readFileSync(join(sandbox, 'apps/desktop/src/main.ts'), 'utf8')
  const { needsWelcome } = await import(pathToFileURL(join(sandbox, 'apps/desktop/src/welcome-api.ts')).href)
  const projectManager = readFileSync(join(sandbox, 'apps/desktop/src/project-manager.ts'), 'utf8')

  for (const loggedIn of [false, true]) {
    for (const hasApiKey of [false, true]) {
      assert.equal(needsWelcome({ loggedIn, hasApiKey }), false)
    }
  }
  // 登出与会话过期两处重弹回路必须删除
  assert.ok(!main.includes("previousAccountStatus === 'credential-stored' && state.status === 'signed-out'"), 'sign-out welcome loop still present')
  assert.ok(!main.includes("pendingWelcomeNotice = 'session-expired'"), 'session-expired welcome loop still present')

  // OWNDSH-PATCH-PROFILE-SEED：首次只播种 bundle；旧 profile 仍迁移 OwnDsh 管理的精确版本
  assert.ok(projectManager.includes("[...WEB_PROFILE.bundles, 'owndsh-plugin']"), 'profile seed missing')
  const seedWrite = `manifest.dependencies['owndsh-plugin'] = ${JSON.stringify(PLUGIN_VERSION)}`
  assert.equal(projectManager.split(seedWrite).length - 1, 1, 'legacy profile migration version missing')
  assert.ok(projectManager.includes('  rmSync,\n'), 'stale profile migration import missing')
  assert.ok(projectManager.includes("rmSync(installedPath, { recursive: true, force: true })"), 'stale profile plugin migration missing')

  // OWNDSH-PATCH-RUNTIME-DEPENDENCY：官方运行树携带插件
  assert.ok(projectManager.includes(`'owndsh-plugin': ${JSON.stringify(PLUGIN_VERSION)}`), 'runtime dependency missing')

  // OWNDSH-PACKAGING：未配置官方策略时跳过强制更新策略注入
  const policyEnv = readFileSync(join(sandbox, 'apps/desktop/scripts/desktop-policy-environment.mjs'), 'utf8')
  assert.ok(policyEnv.includes("if (configuredOrigin === '') return undefined"), 'policy bypass missing')

  // 官方 rc.5 已提供 macOS unsigned 入口；OwnDsh 只复用其路径。
  const packageEnvironment = readFileSync(join(sandbox, 'apps/desktop/scripts/desktop-package-environment.mjs'), 'utf8')
  assert.ok(packageEnvironment.includes('localMacOSPackageEnvironment'), 'official macOS unsigned environment missing')
  assert.ok(packageEnvironment.includes("DSH_DESKTOP_APP_ID: 'com.owndsh.desktop'"), 'macOS unsigned appId must preserve OwnDsh update identity')
  const prepareDsh = readFileSync(join(sandbox, 'apps/desktop/scripts/prepare-dsh.ts'), 'utf8')
  assert.ok(prepareDsh.includes('writeFileSync(dshManifestPath, '), 'runtime dependency manifest must be persisted')
  assert.ok(prepareDsh.includes(`'owndsh-plugin': ${JSON.stringify(PLUGIN_VERSION)}`), 'runtime dsh dependency missing')
  const packageTarget = readFileSync(join(sandbox, 'apps/desktop/scripts/package-target.ts'), 'utf8')
  assert.ok(packageTarget.includes("package:mac:arm64:unsigned") || packageTarget.includes('localMacOSPackageEnvironment'), 'official macOS unsigned path missing')

  // OWNDSH-BRANDING：官方身份切换为 OwnDsh Desktop，并与官方安装并行。
  const builder = readFileSync(join(sandbox, 'apps/desktop/scripts/electron-builder-config.mjs'), 'utf8')
  assert.ok(builder.includes("productName: 'OwnDsh Desktop'"), 'OwnDsh product name missing')
  assert.ok(builder.includes('artifactName: `owndsh-desktop-'), 'OwnDsh artifact name missing')
  assert.ok(builder.includes("protocols: [{ name: 'OwnDsh Desktop', schemes: ['owndsh'] }]"), 'OwnDsh protocol missing')
  assert.ok(builder.includes('NSLocalNetworkUsageDescription:'), 'macOS local network usage description missing')
  assert.ok(builder.includes('output.suffix'), 'official unsigned artifact suffix missing')
  assert.ok(builder.includes("'--identifier', appId, '--requirements', requirement"), 'stable macOS unsigned requirement missing')
  assert.ok(builder.includes("await promisify(execFile)('/usr/bin/codesign', [\n          '--force', '--sign', '-', '--options', 'runtime',"), 'stable requirement must only re-sign the outer app')
  assert.ok(builder.includes("'--entitlements', fileURLToPath(new URL('./macos-entitlements.plist', import.meta.url))"), 'outer ad-hoc signature must preserve official entitlements')
  assert.ok(builder.includes("['--verify', '--deep', '--strict', appPath]"), 'macOS unsigned signature verification missing')
  assert.ok(builder.includes("target: unsigned ? ['dmg', 'zip'] : ['dmg', 'zip']"), 'unsigned macOS ZIP target missing')

  // OWNDSH-GITHUB-UPDATES：unsigned 包携带 OwnDsh GitHub Release 更新源。
  assert.ok(builder.includes("https://github.com/boe1900/owndsh-desktop/releases/latest/download"), 'OwnDsh GitHub update source missing')
  assert.ok(builder.includes("publish: update === undefined ? null : [{ provider: 'generic', url: update.publicUrl, channel: update.channel }]"), 'GitHub update feed metadata missing')

  assert.ok(builder.includes("CFBundleLocalizations: ['en', 'zh_CN', 'ja', 'es', 'fr', 'de', 'ru', 'pt']"), 'official macOS language declarations must remain intact')
  const { readInstallerLocales } = await import(pathToFileURL(join(sandbox, 'apps/desktop/scripts/installer-locales.mjs')).href)
  const installerLocales = readInstallerLocales()
  assert.deepEqual(installerLocales.map(locale => locale.id).sort(), ['de_DE', 'en_US', 'es_ES', 'fr_FR', 'ja_JP', 'pt_BR', 'ru_RU', 'zh_CN'])
  for (const locale of installerLocales) {
    for (const key of ['INSTALLER_LAUNCH_FAILED', 'INSTALLER_RUNNING', 'INSTALLER_PATH_OWNERSHIP']) {
      assert.ok(locale.strings[key].includes('OwnDsh Desktop'), `${locale.id} ${key} must use OwnDsh branding`)
    }
    assert.ok(!JSON.stringify(locale).includes('DeepSeek Harness'), `${locale.id} installer must not retain official branding`)
  }

  // OWNDSH-ACCOUNT-MENU：更多菜单不再暴露官方登录和反馈入口。
  const accountMenu = readFileSync(join(sandbox, 'packages/client/ui-settings-account/src/client/AccountMenu.tsx'), 'utf8')
  assert.ok(accountMenu.includes("id: 'settings'"), 'settings menu item was removed')
  assert.ok(accountMenu.includes("id: 'signout'"), 'signed-in sign-out menu item was removed')
  assert.ok(!accountMenu.includes("id: 'contact'"), 'official feedback menu item still present')
  assert.ok(!accountMenu.includes("id: 'signin'"), 'official sign-in menu item still present')
  assert.ok(accountMenu.includes('refreshAccount, renderSlot,'), 'official notification slot injection must remain intact')
  assert.ok(!accountMenu.includes('SignInDialog'), 'official sign-in dialog still mounted from account menu')

  assert.ok(main.includes("process.env.DSH_HOME ??= join(homedir(), '.owndsh')"), 'OwnDsh home default missing')
  assert.ok(main.includes("app.commandLine.getSwitchValue('user-data-dir') || join(app.getPath('appData'), 'OwnDsh Desktop')"), 'explicit Electron user data isolation must remain available')
  assert.ok(main.includes("app.setPath('userData', ownDshUserData)"), 'OwnDsh userData isolation missing')
  assert.ok(main.includes("setAsDefaultProtocolClient('owndsh')"), 'OwnDsh external protocol missing')
  assert.ok(main.includes("url === 'owndsh://open'"), 'OwnDsh protocol wake-up missing')

  // rc.5 官方 Host 已使用回环地址和操作系统分配的端口。
  const desktopHost = readFileSync(join(sandbox, 'apps/desktop-host/src/index.ts'), 'utf8')
  assert.ok(desktopHost.includes("args: ['--no-open', '--host', '127.0.0.1', '--port', '0']"), 'official Host must use isolated loopback port')

  const locale = readFileSync(join(sandbox, 'apps/desktop/src/locale.ts'), 'utf8')
  assert.ok(locale.includes("aboutProduct: 'OwnDsh Desktop'"), 'OwnDsh English locale missing')
  assert.ok(locale.includes("aboutMenu: '关于 OwnDsh Desktop'"), 'OwnDsh Chinese locale missing')
  for (const language of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
    const block = locale.split(`export const ${language} = {`)[1]?.split('\n}')[0]
    assert.ok(block, `${language} desktop locale missing`)
    for (const key of ['aboutMenu', 'aboutProduct', 'welcomeTitle', 'welcomeBrand', 'welcomeTaglineBrand', 'updateTitle']) {
      assert.ok(new RegExp(`${key}: ['\"](?=[^\n]*OwnDsh Desktop)`).test(block), `${language} ${key} must use OwnDsh branding`)
    }
  }

  for (const [sourceName, targetName] of [
    ['icon-1104.png', 'icon.png'],
    ['icon-windows.png', 'icon-windows.png'],
    ['icon-macos.png', 'icon-macos.png'],
    ['tray-windows.ico', 'tray-windows.ico'],
  ]) {
    assert.deepEqual(
      readFileSync(join(sandbox, 'apps/desktop/resources', targetName)),
      readFileSync(join(REPO_ROOT, 'assets', sourceName)),
      `${targetName} was not replaced with OwnDsh artwork`,
    )
  }

  for (const name of ['.env.windows.example', '.env.macos.example']) {
    const env = readFileSync(join(sandbox, 'apps/desktop', name), 'utf8')
    assert.ok(env.includes('DSH_DESKTOP_APP_ID=com.owndsh.desktop'), `${name} OwnDsh appId missing`)
  }

  for (const [file, expected] of [
    ['apps/desktop/cli/owndsh.cmd', 'OwnDsh Desktop.exe'],
    ['apps/desktop/cli/owndsh', 'OwnDsh Desktop"'],
    ['apps/desktop/cli/owndsh', 'DSH_HOME'],
    ['apps/desktop/cli/owndsh', 'case "${DSH_HOME-}" in' + " '') DSH_HOME=\"$HOME/.owndsh\""],
    ['apps/desktop/cli/owndsh.cmd', 'DSH_HOME=%USERPROFILE%'],
    ['apps/desktop/scripts/prepare-cli.ts', "'owndsh.cmd' : 'owndsh'"],
    ['apps/desktop/src/command-manager-entry.ts', "/usr/local/bin/owndsh"],
    ['apps/desktop/src/command-management.ts', 'command -v owndsh'],
    ['apps/desktop/src/command-installation.ts', '.owndsh-desktop-command.json'],
    ['apps/desktop/scripts/command-path.ps1', 'Software\\OwnDsh\\Command'],
    ['apps/desktop/scripts/command-path.ps1', "'owndsh.cmd'"],
    ['apps/desktop/scripts/package-macos.ts', 'owndsh-desktop-${version}-mac-${arch}'],
    ['apps/desktop/scripts/desktop-upload-plan.ts', 'owndsh-desktop-${buildVersion}-${target.os}-${target.arch}'],
    ['apps/desktop/scripts/desktop-build-version-discovery.ts', 'owndsh-desktop-'],
  ]) {
    assert.ok(readFileSync(join(sandbox, file), 'utf8').includes(expected), `${file} OwnDsh identity missing`)
  }

  assert.equal(readFileSync(join(sandbox, 'apps/desktop/cli/owndsh'), 'utf8').split('\n', 1)[0], '#!/bin/sh', 'macOS CLI shebang must remain first')
  assert.equal(readFileSync(join(sandbox, 'apps/desktop/cli/owndsh.cmd'), 'utf8').split(/\r?\n/, 1)[0], '@echo off', 'Windows CLI echo control must remain first')
  assert.equal(existsSync(join(sandbox, 'apps/desktop/cli/dsh')), false, 'official macOS CLI name still present')
  assert.equal(existsSync(join(sandbox, 'apps/desktop/cli/dsh.cmd')), false, 'official Windows CLI name still present')

  await verifyWebBoot(readFileSync(join(sandbox, 'apps/web/src/main.ts'), 'utf8'))

  console.log('owndsh: all seams verified on', PLUGIN_VERSION)
} finally {
  rmSync(sandbox, { recursive: true, force: true })
}
