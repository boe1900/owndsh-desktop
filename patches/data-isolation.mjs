import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { applyPatch } from './apply.mjs'

/** Keep the application lock stable while routing Host data and Chromium storage per account. */
export async function dataIsolation(source) {
  await copyFile(new URL('./account-profile.ts', import.meta.url), join(source, 'apps/desktop/src/account-profile.ts'))
  await applyPatch(source, {
    file: 'apps/desktop/src/main.ts',
    replacements: [
      [`import { join } from 'node:path'`, `import { homedir } from 'node:os'
import { accountProfile } from './account-profile.ts'
import { join } from 'node:path'`],
      [`let windowsLanguage: string | undefined = readDesktopLocaleCache(app.getPath('userData'))`,
        `// OWNDSH-DATA-ISOLATION: keep the parent root stable across app.relaunch().
if (process.env.DSH_HOME?.trim() === '') delete process.env.DSH_HOME
process.env.DSH_HOME ??= join(homedir(), '.owndsh')
const ownDshUserData = app.commandLine.getSwitchValue('user-data-dir') || join(app.getPath('appData'), 'OwnDsh Desktop')
const ownDshAccount = accountProfile(process.env.DSH_HOME, ownDshUserData, () => {
  app.relaunch()
  quitWithoutConfirmation()
})
app.setPath('userData', ownDshUserData)
app.setPath('sessionData', ownDshAccount.sessionData)
let windowsLanguage: string | undefined = readDesktopLocaleCache(app.getPath('userData'))`],
      ['resolveDesktopPaths()', 'resolveDesktopPaths(ownDshAccount.home)', 2],
      ['environment: { ...hostEnvironment, DSH_CLIENT_VERSION:', 'environment: { ...hostEnvironment, ...ownDshAccount.environment, DSH_CLIENT_VERSION:'],
      ['channels: [textures.channel]', 'channels: [textures.channel, ownDshAccount.channel]'],
      ['    await startup\n    if (backend.host === undefined || hostUrl === undefined)',
        '    await startup\n    await ownDshAccount.beforeBoot()\n    if (!ownDshAccount.unlocked || backend.host === undefined || hostUrl === undefined)'],
      ['if (backend.host === undefined || hostUrl === undefined || hostCookie === undefined)',
        'if (!ownDshAccount.unlocked || backend.host === undefined || hostUrl === undefined || hostCookie === undefined)'],
      ['if (hostUrl === undefined || hostCookie === undefined || details.webContentsId',
        'if (!ownDshAccount.unlocked || hostUrl === undefined || hostCookie === undefined || details.webContentsId'],
    ],
  })
}
