import { applyPatch } from './apply.mjs'

const UPDATE_URL = 'https://github.com/boe1900/owndsh-desktop/releases/latest/download'

/**
 * 让公开 unsigned 包从 OwnDsh GitHub Release 读取更新元数据。
 * @param source - 临时官方 checkout 根目录
 */
export async function githubUpdates(source) {
  await applyPatch(source, {
    file: 'apps/desktop/scripts/electron-builder-config.mjs',
    replacements: [
      [`  const update = unsigned ? undefined : resolveDesktopAutoUpdateConfig(env, resolvedPlatform, resolvedArch)`,
        `  // OWNDSH-GITHUB-UPDATES: unsigned 公共包从 OwnDsh GitHub Release 读取 nightly feed。
  const update = unsigned
  ? { publicUrl: ${JSON.stringify(UPDATE_URL)}, channel: 'nightly' }
    : resolveDesktopAutoUpdateConfig(env, resolvedPlatform, resolvedArch)`],
      [`    publish: update === undefined ? null : [{ provider: 'generic', url: update.publicUrl, channel: update.channel }],`,
        `    // OWNDSH-GITHUB-UPDATES: --publish never 只禁止上传，保留 app-update.yml 供已发布 Release 使用。
    publish: update === undefined ? null : [{ provider: 'generic', url: update.publicUrl, channel: update.channel }],`],
    ],
  })
}
