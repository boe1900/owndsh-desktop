import { rename } from 'node:fs/promises'
import { join } from 'node:path'
import { applyPatch } from './apply.mjs'

/**
 * 把官方命令入口改名，避免两个 Desktop 安装覆盖同一个全局命令。
 * @param source - 临时官方 checkout 根目录
 */
export async function cliIsolation(source) {
  for (const [from, to] of [
    ['apps/desktop/cli/dsh', 'apps/desktop/cli/owndsh'],
    ['apps/desktop/cli/dsh.cmd', 'apps/desktop/cli/owndsh.cmd'],
  ]) await rename(join(source, from), join(source, to))

  await applyPatch(source, {
    file: 'apps/desktop/cli/owndsh.cmd',
    replacements: [['DeepSeek Harness.exe', 'OwnDsh Desktop.exe']],
  })

  await applyPatch(source, {
    file: 'apps/desktop/cli/owndsh',
    replacements: [['DeepSeek Harness"', 'OwnDsh Desktop"']],
  })

  await applyPatch(source, {
    file: 'apps/desktop/cli/owndsh',
    replacements: [[
      'set -e\n',
      "set -e\ncase \"${DSH_HOME-}\" in '') DSH_HOME=\"$HOME/.owndsh\"; export DSH_HOME ;; *[![:space:]]*) ;; *) DSH_HOME=\"$HOME/.owndsh\"; export DSH_HOME ;; esac\n",
    ]],
  })

  await applyPatch(source, {
    file: 'apps/desktop/cli/owndsh.cmd',
    replacements: [[
      'set "ELECTRON_RUN_AS_NODE=1"',
      '@if not defined DSH_HOME set "DSH_HOME=%USERPROFILE%\\.owndsh"\n@set "ELECTRON_RUN_AS_NODE=1"',
    ]],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/prepare-cli.ts',
    replacements: [[
      "  const name = platform === 'win32' ? 'dsh.cmd' : 'dsh'",
      "  const name = platform === 'win32' ? 'owndsh.cmd' : 'owndsh'",
    ]],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/command-manager-entry.ts',
    replacements: [[
      "    const options = { destination: '/usr/local/bin/dsh', launcher: join(resources, 'runtime', 'cli', 'bin', 'dsh'),",
      "    const options = { destination: '/usr/local/bin/owndsh', launcher: join(resources, 'runtime', 'cli', 'bin', 'owndsh'),",
    ]],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/command-management.ts',
    replacements: [
      ["? join(value.directory, 'dsh.cmd') : value.destination", "? join(value.directory, 'owndsh.cmd') : value.destination"],
      ['command -v dsh', 'command -v owndsh'],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/command-installation.ts',
    replacements: [[
      "  return join(dirname(options.destination), '.dsh-desktop-command.json')",
      "  return join(dirname(options.destination), '.owndsh-desktop-command.json')",
    ]],
  })

  await applyPatch(source, {
    file: 'apps/desktop/scripts/command-path.ps1',
    replacements: [
      ["'dsh.cmd'", "'owndsh.cmd'", 2],
      ["('dsh' + $extension)", "('owndsh' + $extension)"],
      ["'Software\\DeepSeekHarness\\Command'", "'Software\\OwnDsh\\Command'"],
      ["'Global\\DeepSeekHarness.Command.'", "'Global\\OwnDsh.Command.'"],
    ],
  })

  await applyPatch(source, {
    file: 'apps/desktop/src/locale.ts',
    replacements: [
      ['Manage dsh Command…', 'Manage owndsh Command…'],
      ['Manage dsh Command', 'Manage owndsh Command', 2],
      ['Current dsh command: {path}', 'Current owndsh command: {path}'],
      ['Another dsh takes precedence.', 'Another owndsh takes precedence.'],
      ['another dsh installation may take precedence.', 'another owndsh installation may take precedence.'],
      ['managing the dsh command.', 'managing the owndsh command.'],
      ['run dsh --version.', 'run owndsh --version.'],
      ['管理 dsh 命令…', '管理 owndsh 命令…'],
      ['管理 dsh 命令', '管理 owndsh 命令', 3],
      ['当前 dsh 命令：{path}', '当前 owndsh 命令：{path}'],
      ['另一个 dsh 的优先级更高。', '另一个 owndsh 的优先级更高。'],
      ['另一个 dsh 安装可能具有更高优先级。', '另一个 owndsh 安装可能具有更高优先级。'],
      ['运行 dsh --version。', '运行 owndsh --version。'],
    ],
  })
}
