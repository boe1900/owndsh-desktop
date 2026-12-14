import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { applyPatch } from './apply.mjs'

/**
 * 预置 owndsh-plugin：首次创建 profile 时只播种 bundle 名称，并加入官方运行树。
 * @param source - 临时官方 checkout 根目录
 * @param pluginVersion - 预置的 owndsh-plugin 精确版本
 */
export async function pluginSeed(source, pluginVersion) {
  await applyPatch(source, {
    file: 'apps/desktop/src/project-manager.ts',
    replacements: [
      ['  existsSync,\n', '  existsSync,\n  rmSync,\n'],
      [`export function createPluginProfile(projectDir: string): void {
  initProfile(projectDir, WEB_PROFILE.bundles)
}`,
        `export function createPluginProfile(projectDir: string): void {
  // OWNDSH-PATCH-PROFILE-SEED: 首次播种；只迁移 OwnDsh 精确版本，用户卸载/禁用不复活。
  const fresh = !existsSync(join(projectDir, 'package.json'))
  initProfile(projectDir, fresh ? [...WEB_PROFILE.bundles, 'owndsh-plugin'] : WEB_PROFILE.bundles)
  const manifestPath = join(projectDir, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (fresh) {
    writeJson(manifestPath, manifest)
    return
  }
  const dependency = manifest.dependencies?.['owndsh-plugin']
  if (typeof dependency !== 'string') return
  const installedPath = join(projectDir, 'node_modules', 'owndsh-plugin')
  let installedVersion
  try {
    installedVersion = JSON.parse(readFileSync(join(installedPath, 'package.json'), 'utf8')).version
  } catch {}
  if (dependency === installedVersion && installedVersion !== ${JSON.stringify(pluginVersion)}) {
    manifest.dependencies['owndsh-plugin'] = ${JSON.stringify(pluginVersion)}
    writeJson(manifestPath, manifest)
    rmSync(installedPath, { recursive: true, force: true })
  }
}`],
      ['    dependencies: desktopCorePackageOverrides(packageSet),\n',
        `    // OWNDSH-PATCH-RUNTIME-DEPENDENCY: 官方运行树额外携带 OwnDsh 插件，profile 才能开箱即用。
    dependencies: { ...desktopCorePackageOverrides(packageSet), 'owndsh-plugin': ${JSON.stringify(pluginVersion)} },
`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/prepare-dsh.ts',
    replacements: [
      [`    cpSync(modules, join(DSH_OUTPUT_ROOT, 'node_modules'), {
        recursive: true, dereference: true,
        filter: source => desktopRuntimeFileExclusion(relative(modules, source), target, officeEngine) === undefined,
      })
    })
    writeFileSync(join(DSH_OUTPUT_ROOT, 'package.json'),`,
        `    cpSync(modules, join(DSH_OUTPUT_ROOT, 'node_modules'), {
        recursive: true, dereference: true,
        filter: source => desktopRuntimeFileExclusion(relative(modules, source), target, officeEngine) === undefined,
      })
    })
    // OWNDSH-PATCH-RUNTIME-RESOLUTION: profile resolver walks dsh's dependency tree.
    const dshManifestPath = join(DSH_OUTPUT_ROOT, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
    const dshManifest = JSON.parse(readFileSync(dshManifestPath, 'utf8')) as { dependencies?: Record<string, string> }
    dshManifest.dependencies = { ...dshManifest.dependencies, 'owndsh-plugin': ${JSON.stringify(pluginVersion)} }
    writeFileSync(dshManifestPath, \`\${JSON.stringify(dshManifest, undefined, 2)}\\n\`)
    writeFileSync(join(DSH_OUTPUT_ROOT, 'package.json'),`],
    ],
  })
}
