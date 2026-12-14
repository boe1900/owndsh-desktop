import { applyPatch } from './apply.mjs'

/**
 * 社区包没有官方强制更新策略服务；origin 未配置时返回 undefined。
 * @param source - 临时官方 checkout 根目录
 */
export async function packaging(source) {
  await applyPatch(source, {
    file: 'apps/desktop/scripts/desktop-policy-environment.mjs',
    replacements: [
      [`  const name = deployment === 'test' ? 'DSH_DESKTOP_MANDATORY_UPDATE_TEST_ORIGIN' : 'DSH_DESKTOP_MANDATORY_UPDATE_PROD_ORIGIN'\n  const selected = origin(environment[name], name)`,
        `  const name = deployment === 'test' ? 'DSH_DESKTOP_MANDATORY_UPDATE_TEST_ORIGIN' : 'DSH_DESKTOP_MANDATORY_UPDATE_PROD_ORIGIN'\n  // OWNDSH-PACKAGING: 社区包不内置官方强制更新策略；origin 未配置时跳过策略注入。\n  const configuredOrigin = environment[name]?.trim() ?? ''\n  if (configuredOrigin === '') return undefined\n  const selected = origin(configuredOrigin, name)`],
    ],
  })
}
