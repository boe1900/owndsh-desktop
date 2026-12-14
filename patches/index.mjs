import { loginGate } from './login-gate.mjs'
import { pluginSeed } from './plugin-seed.mjs'
import { packaging } from './packaging.mjs'
import { branding } from './branding.mjs'
import { cliIsolation } from './cli-isolation.mjs'
import { dataIsolation } from './data-isolation.mjs'
import { githubUpdates } from './github-updates.mjs'
import { accountMenu } from './account-menu.mjs'
import { remoteWorkspace } from './remote-workspace.mjs'

/**
 * 施加全部 OwnDsh 发行补丁。
 * @param source - 临时官方 checkout 根目录
 * @param pluginVersion - 预置的 owndsh-plugin 精确版本
 */
export async function applyPatches(source, pluginVersion) {
  await branding(source)
  await cliIsolation(source)
  await dataIsolation(source)
  await loginGate(source)
  await pluginSeed(source, pluginVersion)
  await packaging(source)
  await githubUpdates(source)
  await accountMenu(source)
  await remoteWorkspace(source)
}
