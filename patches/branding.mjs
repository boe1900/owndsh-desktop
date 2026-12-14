import { copyFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { applyPatch } from './apply.mjs'

const REPO_ROOT = resolve(import.meta.dirname, '..')

/**
 * 把 OwnDsh 的固定尺寸资源放进官方资源目录。
 * @param source - 临时官方 checkout 根目录
 */
async function copyBrandAssets(source) {
  const resources = join(source, 'apps/desktop/resources')
  for (const [name, target] of [
    ['icon-1104.png', 'icon.png'],
    ['icon-windows.png', 'icon-windows.png'],
    ['icon-macos.png', 'icon-macos.png'],
    ['tray-windows.ico', 'tray-windows.ico'],
  ]) {
    await copyFile(join(REPO_ROOT, 'assets', name), join(resources, target))
  }
}

/**
 * 施加 OwnDsh Desktop 的可见身份和平台资源补丁。
 * @param source - 临时官方 checkout 根目录
 */
export async function branding(source) {
  await applyPatch(source, {
    file: 'packages/client/ui-brand-official/src/client/index.ts',
    replacements: [["  if (process.env.DSH_CLIENT_BUILD_PROFILE !== 'official') return\n", '']],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/electron-builder-config.mjs',
    replacements: [
      [`    protocols: [{ name: 'DeepSeek Harness', schemes: ['dsh'] }],`,
        `    protocols: [{ name: 'OwnDsh Desktop', schemes: ['owndsh'] }],`],
      [`    productName: 'DeepSeek Harness',`, `    productName: 'OwnDsh Desktop',`],
      ['    artifactName: `deepseek-harness-\\${version}-\\${os}-\\${arch}${output.suffix}.\\${ext}`,',
        '    artifactName: `owndsh-desktop-\\${version}-\\${os}-\\${arch}${output.suffix}.\\${ext}`,'],
      [`      target: unsigned ? ['dmg'] : ['dmg', 'zip'],`,
        `      target: unsigned ? ['dmg', 'zip'] : ['dmg', 'zip'],`],
      [`      if (context.electronPlatformName !== 'darwin' || unsigned) return
      const appPath = join(context.appOutDir, \`\${context.packager.appInfo.productFilename}.app\`)
      if (update !== undefined) {`,
        `      if (context.electronPlatformName !== 'darwin') return
      const appPath = join(context.appOutDir, \`\${context.packager.appInfo.productFilename}.app\`)
      if (unsigned) {
        // Keep electron-builder's nested signatures; only the outer requirement must be stable for ShipIt.
        const requirement = \`=designated => identifier "\${appId}"\`
        await promisify(execFile)('/usr/bin/codesign', [
          '--force', '--sign', '-', '--options', 'runtime',
          '--entitlements', fileURLToPath(new URL('./macos-entitlements.plist', import.meta.url)),
          '--identifier', appId, '--requirements', requirement, appPath,
        ])
        await promisify(execFile)('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath])
        return
      }
      if (update !== undefined) {`],
      [`        NSMicrophoneUsageDescription: 'DeepSeek Harness uses your microphone to transcribe speech into message drafts.',`,
        `        NSMicrophoneUsageDescription: 'OwnDsh Desktop uses your microphone to transcribe speech into message drafts.',
        NSLocalNetworkUsageDescription: 'OwnDsh Desktop needs access to your local network to connect to the enterprise server.',`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/electron-builder.config.d.mts',
    replacements: [
      [`readonly protocols: readonly [{ readonly name: 'DeepSeek Harness'; readonly schemes: readonly ['dsh'] }]`,
        `readonly protocols: readonly [{ readonly name: 'OwnDsh Desktop'; readonly schemes: readonly ['owndsh'] }]`],
      [`      readonly NSMicrophoneUsageDescription: string`,
        `      readonly NSMicrophoneUsageDescription: string
      readonly NSLocalNetworkUsageDescription: string`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/main.ts',
    replacements: [
      [`    applicationName: 'DeepSeek Harness',`, `    applicationName: 'OwnDsh Desktop',`],
      [`  if (app.isPackaged || process.env.DSH_DESKTOP_DEV_APP === '1') app.setAsDefaultProtocolClient('dsh')`,
        `  if (app.isPackaged || process.env.DSH_DESKTOP_DEV_APP === '1') app.setAsDefaultProtocolClient('owndsh')`],
      [`    if (url === 'dsh://open' || url === 'dsh://open/') focusPrimaryWindow()`,
        `    if (url === 'owndsh://open' || url === 'owndsh://open/') focusPrimaryWindow()`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/locale.ts',
    replacements: [
      [`  aboutMenu: 'About DeepSeek Harness',`, `  aboutMenu: 'About OwnDsh Desktop',`],
      [`  aboutProduct: 'DeepSeek Harness',`, `  aboutProduct: 'OwnDsh Desktop',`, 8],
      [`  hideApplication: 'Hide DeepSeek Harness',`, `  hideApplication: 'Hide OwnDsh Desktop',`],
      [`  quitApplication: 'Quit DeepSeek Harness',`, `  quitApplication: 'Quit OwnDsh Desktop',`],
      [`  openApplication: 'Open DeepSeek Harness',`, `  openApplication: 'Open OwnDsh Desktop',`],
      [`  quitTitle: 'Quit DeepSeek Harness?',`, `  quitTitle: 'Quit OwnDsh Desktop?',`],
      [`  startupFailed: 'DeepSeek Harness is unavailable',`, `  startupFailed: 'OwnDsh Desktop is unavailable',`],
      [`  welcomeTitle: 'DeepSeek Harness',`, `  welcomeTitle: 'OwnDsh Desktop',`, 8],
      [`  welcomeBrand: 'DeepSeek Harness',`, `  welcomeBrand: 'OwnDsh Desktop',`, 8],
      [`  welcomeTaglineBrand: 'DeepSeek Harness',`, `  welcomeTaglineBrand: 'OwnDsh Desktop',`, 8],
      [`  updateTitle: 'DeepSeek Harness Update',`, `  updateTitle: 'OwnDsh Desktop Update',`],
      [`  aboutMenu: '关于 DeepSeek Harness',`, `  aboutMenu: '关于 OwnDsh Desktop',`],
      [`  hideApplication: '隐藏 DeepSeek Harness',`, `  hideApplication: '隐藏 OwnDsh Desktop',`],
      [`  quitApplication: '退出 DeepSeek Harness',`, `  quitApplication: '退出 OwnDsh Desktop',`],
      [`  openApplication: '打开 DeepSeek Harness',`, `  openApplication: '打开 OwnDsh Desktop',`],
      [`  quitTitle: '退出 DeepSeek Harness？',`, `  quitTitle: '退出 OwnDsh Desktop？',`],
      [`  startupFailed: 'DeepSeek Harness 无法使用',`, `  startupFailed: 'OwnDsh Desktop 无法使用',`],
      [`  updateTitle: 'DeepSeek Harness 更新',`, `  updateTitle: 'OwnDsh Desktop 更新',`],
      [`  aboutMenu: 'DeepSeek Harness について',`, `  aboutMenu: 'OwnDsh Desktop について',`],
      [`  hideApplication: 'DeepSeek Harness を隠す',`, `  hideApplication: 'OwnDsh Desktop を隠す',`],
      [`  quitApplication: 'DeepSeek Harness を終了',`, `  quitApplication: 'OwnDsh Desktop を終了',`],
      [`  openApplication: 'DeepSeek Harness を開く',`, `  openApplication: 'OwnDsh Desktop を開く',`],
      [`  quitTitle: 'DeepSeek Harness を終了しますか？',`, `  quitTitle: 'OwnDsh Desktop を終了しますか？',`],
      [`  startupFailed: 'DeepSeek Harness を利用できません',`, `  startupFailed: 'OwnDsh Desktop を利用できません',`],
      [`  updateTitle: 'DeepSeek Harness アップデート',`, `  updateTitle: 'OwnDsh Desktop アップデート',`],
      [`  aboutMenu: 'Acerca de DeepSeek Harness',`, `  aboutMenu: 'Acerca de OwnDsh Desktop',`],
      [`  hideApplication: 'Ocultar DeepSeek Harness',`, `  hideApplication: 'Ocultar OwnDsh Desktop',`, 2],
      [`  quitApplication: 'Salir de DeepSeek Harness',`, `  quitApplication: 'Salir de OwnDsh Desktop',`],
      [`  openApplication: 'Abrir DeepSeek Harness',`, `  openApplication: 'Abrir OwnDsh Desktop',`],
      [`  quitTitle: '¿Salir de DeepSeek Harness?',`, `  quitTitle: '¿Salir de OwnDsh Desktop?',`],
      [`  startupFailed: 'DeepSeek Harness no está disponible',`, `  startupFailed: 'OwnDsh Desktop no está disponible',`],
      [`  updateTitle: 'Actualización DeepSeek Harness',`, `  updateTitle: 'Actualización OwnDsh Desktop',`],
      [`  aboutMenu: 'À propos de DeepSeek Harness',`, `  aboutMenu: 'À propos de OwnDsh Desktop',`],
      [`  hideApplication: 'Masquer DeepSeek Harness',`, `  hideApplication: 'Masquer OwnDsh Desktop',`],
      [`  quitApplication: 'Quitter DeepSeek Harness',`, `  quitApplication: 'Quitter OwnDsh Desktop',`],
      [`  openApplication: 'Ouvrir DeepSeek Harness',`, `  openApplication: 'Ouvrir OwnDsh Desktop',`],
      [`  quitTitle: 'Quitter DeepSeek Harness ?',`, `  quitTitle: 'Quitter OwnDsh Desktop ?',`],
      [`  startupFailed: "DeepSeek Harness n'est pas disponible",`, `  startupFailed: "OwnDsh Desktop n'est pas disponible",`],
      [`  updateTitle: 'Mise à jour DeepSeek Harness',`, `  updateTitle: 'Mise à jour OwnDsh Desktop',`],
      [`  aboutMenu: 'Über DeepSeek Harness',`, `  aboutMenu: 'Über OwnDsh Desktop',`],
      [`  hideApplication: 'DeepSeek Harness ausblenden',`, `  hideApplication: 'OwnDsh Desktop ausblenden',`],
      [`  quitApplication: 'DeepSeek Harness beenden',`, `  quitApplication: 'OwnDsh Desktop beenden',`],
      [`  openApplication: 'DeepSeek Harness öffnen',`, `  openApplication: 'OwnDsh Desktop öffnen',`],
      [`  quitTitle: 'DeepSeek Harness beenden?',`, `  quitTitle: 'OwnDsh Desktop beenden?',`],
      [`  startupFailed: 'DeepSeek Harness ist nicht verfügbar',`, `  startupFailed: 'OwnDsh Desktop ist nicht verfügbar',`],
      [`  updateTitle: 'DeepSeek Harness-Update',`, `  updateTitle: 'OwnDsh Desktop-Update',`],
      [`  aboutMenu: 'О DeepSeek Harness',`, `  aboutMenu: 'О OwnDsh Desktop',`],
      [`  hideApplication: 'Скрыть DeepSeek Harness',`, `  hideApplication: 'Скрыть OwnDsh Desktop',`],
      [`  quitApplication: 'Выйти из DeepSeek Harness',`, `  quitApplication: 'Выйти из OwnDsh Desktop',`],
      [`  openApplication: 'Открыть DeepSeek Harness',`, `  openApplication: 'Открыть OwnDsh Desktop',`],
      [`  quitTitle: 'Выйти из DeepSeek Harness?',`, `  quitTitle: 'Выйти из OwnDsh Desktop?',`],
      [`  startupFailed: 'DeepSeek Harness недоступен.',`, `  startupFailed: 'OwnDsh Desktop недоступен.',`],
      [`  updateTitle: 'DeepSeek Harness Обновление',`, `  updateTitle: 'OwnDsh Desktop Обновление',`],
      [`  aboutMenu: 'Sobre DeepSeek Harness',`, `  aboutMenu: 'Sobre OwnDsh Desktop',`],
      [`  quitApplication: 'Sair de DeepSeek Harness',`, `  quitApplication: 'Sair de OwnDsh Desktop',`],
      [`  openApplication: 'Abra DeepSeek Harness',`, `  openApplication: 'Abra OwnDsh Desktop',`],
      [`  quitTitle: 'Sair de DeepSeek Harness?',`, `  quitTitle: 'Sair de OwnDsh Desktop?',`],
      [`  startupFailed: 'DeepSeek Harness não está disponível',`, `  startupFailed: 'OwnDsh Desktop não está disponível',`],
      [`  updateTitle: 'DeepSeek Harness Atualização',`, `  updateTitle: 'OwnDsh Desktop Atualização',`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/development-app.ts',
    replacements: [
      ['      CFBundleIdentifier: `com.deepseek.harness.dev.${createHash(\'sha256\').update(options.appRoot).digest(\'hex\').slice(0, 12)}`,',
        '      CFBundleIdentifier: `com.owndsh.desktop.dev.${createHash(\'sha256\').update(options.appRoot).digest(\'hex\').slice(0, 12)}`,'],
      [`      CFBundleURLTypes: [{ CFBundleURLName: 'DeepSeek Harness', CFBundleURLSchemes: ['dsh'], CFBundleTypeRole: 'Viewer' }],`,
        `      CFBundleURLTypes: [{ CFBundleURLName: 'OwnDsh Desktop', CFBundleURLSchemes: ['owndsh'], CFBundleTypeRole: 'Viewer' }],`],
    ],
  })

  for (const [file, replacements] of [
    ['apps/desktop/scripts/smoke-packaged-runtime.ts', [
      ["'DeepSeek Harness.app'", "'OwnDsh Desktop.app'"],
      ["'DeepSeek Harness.exe'", "'OwnDsh Desktop.exe'"],
      ["'MacOS', 'DeepSeek Harness'", "'MacOS', 'OwnDsh Desktop'"],
    ]],
    ['apps/desktop/scripts/package-target.ts', [["'DeepSeek Harness.app'", "'OwnDsh Desktop.app'", 2]]],
    ['apps/desktop/scripts/package-macos.ts', [
      ["'DeepSeek Harness.app'", "'OwnDsh Desktop.app'"],
      ['`deepseek-harness-${version}-mac-${arch}`', '`owndsh-desktop-${version}-mac-${arch}`'],
    ]],
    ['apps/desktop/scripts/desktop-upload-plan.ts', [['`deepseek-harness-${buildVersion}-${target.os}-${target.arch}`', '`owndsh-desktop-${buildVersion}-${target.os}-${target.arch}`']]],
    ['apps/desktop/scripts/desktop-build-version-discovery.ts', [
      ['/(?:^|\\/)deepseek-harness-(?<version>.+)-(?:mac|win)-(?:arm64|x64)(?:-unsigned|-unnotarized)?\\.(?:exe|dmg|zip)$/u', '/(?:^|\\/)owndsh-desktop-(?<version>.+)-(?:mac|win)-(?:arm64|x64)(?:-unsigned|-unnotarized)?\\.(?:exe|dmg|zip)$/u'],
      ['`${update.binaryKeyPrefix}/deepseek-harness-`', '`${update.binaryKeyPrefix}/owndsh-desktop-`'],
    ]],
    ['apps/desktop/scripts/installed-update-distribution.ts', [['`deepseek-harness-${version}-win-x64.exe`', '`owndsh-desktop-${version}-win-x64.exe`']]],
    ['apps/desktop/scripts/macos-notarization-proxy.ts', [["'com.deepseek.harness'", "'com.owndsh.desktop'"]]],
    ['apps/desktop/installer/extract-report.h', [['L"DeepSeek Harness installer: extraction failed\\r\\n"', 'L"OwnDsh Desktop installer: extraction failed\\r\\n"']]],
    ['apps/desktop/scripts/installer-locales.mjs', [
      ["        result[key] = text", "        result[key] = text.replaceAll('DeepSeek Harness', 'OwnDsh Desktop')"],
    ]],
  ]) {
    await applyPatch(source, { file, replacements })
  }

  for (const file of ['.env.windows.example', '.env.macos.example']) {
    await applyPatch(source, {
      file: `apps/desktop/${file}`,
      replacements: [[`DSH_DESKTOP_APP_ID=com.deepseek.dsh`, `DSH_DESKTOP_APP_ID=com.owndsh.desktop`]],
    })
  }

  await applyPatch(source, {
    file: 'apps/desktop/scripts/desktop-package-environment.mjs',
    replacements: [
      ["    DSH_DESKTOP_APP_ID: 'com.deepseek.harness',", "    DSH_DESKTOP_APP_ID: 'com.owndsh.desktop',"],
    ],
  })

  await copyBrandAssets(source)
}
