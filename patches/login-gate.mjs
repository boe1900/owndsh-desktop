import { applyPatch } from './apply.mjs'

/**
 * 启动、登出和会话过期共用官方欢迎窗口判定。企业登录由插件接管。
 * @param source - 临时官方 checkout 根目录
 */
export async function loginGate(source) {
  await applyPatch(source, {
    file: 'apps/desktop/src/welcome-api.ts',
    replacements: [
      ['export function needsWelcome(authentication: WelcomeAuthentication): boolean {\n  return !authentication.loggedIn && !authentication.hasApiKey\n}',
        `export function needsWelcome(authentication: WelcomeAuthentication): boolean {
  // OWNDSH: 登录由 OwnDsh 企业门禁接管，原生欢迎窗口永不弹出。
  void authentication
  return false
}`],
    ],
  })
}
