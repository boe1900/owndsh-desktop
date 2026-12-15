import { applyPatch } from './apply.mjs'

/**
 * 预置 OwnDsh 插件、官方连接器和插件市场，保留用户在插件管理器中的选择。
 * @param source - 临时官方 checkout 根目录
 * @param pluginVersion - 预置的 owndsh-plugin 精确版本
 */
export async function pluginSeed(source, pluginVersion) {
  await applyPatch(source, {
    file: 'apps/desktop/src/project-manager.ts',
    replacements: [
      ['  existsSync,\n', '  existsSync,\n  rmSync,\n'],
      [`  initProfile(projectDir, DESKTOP_BUNDLES)
  const manifest = readProfileManifest('dsh', projectDir)`,
        `  const extensions = ['@deepseek-ai/dsh-client-ui-connectors', '@deepseek-ai/dsh-experimental-plugin-market-bundle']
  initProfile(projectDir, [...DESKTOP_BUNDLES, ...extensions, 'owndsh-plugin'])
  const manifest = readProfileManifest('dsh', projectDir)
  migrateOwnDshPlugin(projectDir, manifest)`],
      [`    ...bundles.slice(0, hostIndex), DESKTOP_HOST_PACKAGE, ...bundles.slice(hostIndex),
  ])
}`,
        `    ...bundles.slice(0, hostIndex), DESKTOP_HOST_PACKAGE,
    ...(bundles.includes('owndsh-plugin') ? extensions.filter(name => !bundles.includes(name)) : []),
    ...bundles.slice(hostIndex),
  ])
}

function migrateOwnDshPlugin(projectDir: string, manifest: ReturnType<typeof readProfileManifest>): void {
  const dependencies = manifest.dependencies
  if (dependencies === undefined) return
  const dependency = dependencies['owndsh-plugin']
  if (typeof dependency !== 'string') return
  const installedPath = join(projectDir, 'node_modules', 'owndsh-plugin')
  let installedVersion
  try {
    installedVersion = JSON.parse(readFileSync(join(installedPath, 'package.json'), 'utf8')).version
  } catch {}
  if (dependency === installedVersion && installedVersion !== ${JSON.stringify(pluginVersion)}) {
    dependencies['owndsh-plugin'] = ${JSON.stringify(pluginVersion)}
    writeJson(join(projectDir, 'package.json'), manifest)
    rmSync(installedPath, { recursive: true, force: true })
  }
}`],
      // The runtime lock is generated on release day. Scope pnpm's age exception to the pinned package.
      ['    workspaceFile(desktopCorePackageOverrides(packageSet)),',
        `    workspaceFile(desktopCorePackageOverrides(packageSet)) + ${JSON.stringify("minimumReleaseAgeExclude:\n  - 'owndsh-plugin@" + pluginVersion + "'\n")},`],
      ['    dependencies: desktopCorePackageOverrides(packageSet),\n',
        `    // OWNDSH-PATCH-RUNTIME-DEPENDENCY: 官方运行树额外携带 OwnDsh 插件，profile 才能开箱即用。
    dependencies: { ...desktopCorePackageOverrides(packageSet), 'owndsh-plugin': ${JSON.stringify(pluginVersion)} },
`],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/prepare-dsh.ts',
    replacements: [
      [`    writeFileSync(join(DSH_OUTPUT_ROOT, 'package.json'),`,
        `    // OWNDSH-PATCH-RUNTIME-RESOLUTION: profile resolver walks dsh's dependency tree.
    const ownDshRoot = join(DSH_OUTPUT_ROOT, 'node_modules', 'owndsh-plugin')
    const ownDshVersion = manifestVersion(join(ownDshRoot, 'package.json'), 'owndsh-plugin')
    if (ownDshVersion !== ${JSON.stringify(pluginVersion)}) throw new Error('Unexpected bundled owndsh-plugin version: ' + ownDshVersion)
    for (const entry of ['lib/index.js', 'lib/client.js', 'lib/peer-worker.js', 'lib/peer-native.js', 'cordis.patch.yml']) {
      if (!existsSync(join(ownDshRoot, entry))) throw new Error('Missing owndsh-plugin file: ' + entry)
    }
    const dshManifestPath = join(DSH_OUTPUT_ROOT, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
    const dshManifest = JSON.parse(readFileSync(dshManifestPath, 'utf8')) as { dependencies?: Record<string, string> }
    dshManifest.dependencies = { ...dshManifest.dependencies, 'owndsh-plugin': ${JSON.stringify(pluginVersion)} }
    writeFileSync(dshManifestPath, \`\${JSON.stringify(dshManifest, undefined, 2)}\\n\`)
    writeFileSync(join(DSH_OUTPUT_ROOT, 'package.json'),`],
    ],
  })
}
