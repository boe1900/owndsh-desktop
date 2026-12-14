# OwnDsh Desktop

OwnDsh Desktop 基于 DeepSeek Harness 官方 Electron 应用构建，预置企业登录插件。官方源码和插件版本见 [upstream.json](upstream.json)。

## 下载与首次启动

从 [Latest Release](https://github.com/boe1900/owndsh-desktop/releases/latest) 下载对应平台的安装包：Apple Silicon（M 系列）选择 `mac-arm64`，Intel Mac 选择 `mac-x64`，Windows 选择 `win-x64`。

公开 macOS 包没有 Apple Developer 证书签名或 notarization；构建时会生成 ad-hoc 完整性签名供自动更新器校验，首次启动仍可能被 Gatekeeper 拦截：

1. 打开 `.dmg`，将 `OwnDsh Desktop.app` 拖入“应用程序”。
2. 在“应用程序”中右键点击 `OwnDsh Desktop.app`，选择“打开”；如果系统仍拦截，打开“系统设置 → 隐私与安全性”，点击“仍要打开”。
3. 如果提示应用“已损坏”，退出提示后在终端执行：

   ```sh
   xattr -dr com.apple.quarantine "/Applications/OwnDsh Desktop.app"
   ```

   然后重新从“应用程序”打开。应用若安装在其他目录，请相应修改命令中的路径。

Windows 首次运行可能显示 SmartScreen 未验证发布者，选择“更多信息 → 仍要运行”即可。

## 自动更新

Windows 和 macOS 安装包通过 [GitHub Releases](https://github.com/boe1900/owndsh-desktop/releases/latest) 更新。旧版 `0.2.0-rc.2` 及无法通过签名校验的早期 macOS 版本需要先手动安装新版，之后才能自动更新。

## 与官方 Desktop 并行安装

OwnDsh 使用独立的应用数据目录、`owndsh://` 协议和 `owndsh` 命令。默认配置目录为 `~/.owndsh`。如果设置了 `DSH_HOME`，两个客户端都会使用指定目录。

新建配置时自动安装 OwnDsh 插件并引导登录。新配置和首次迁移到新版 Desktop Host 且仍启用 OwnDsh 插件的旧配置，会默认启用官方「插件 → 连接器」和「插件 → 发现」。之后启动会保留用户的开关选择。关闭市场后，企业登录、模型、技能和连接器仍可使用。

升级时，若配置中指定的 OwnDsh 插件版本与已安装版本完全相同，桌面端会将其更新到预置版本。

## 构建与验证

在目标系统/架构使用 Node 24；首次构建需要联网下载官方源码、Electron 和官方工作区运行环境。

```sh
npm test
npm run build
```

`npm test` 用官方源码的临时副本验证补丁和启动行为。已有干净源码时，可设置 `OWNDSH_OFFICIAL_SOURCE` 指向对应版本的目录。`npm run build` 会重新检出锁定的源码并运行官方构建流程。

PR 和手动构建的安装包可在 GitHub Actions 中下载。发布新版本时推送高于当前版本的 `v*` 标签。工作流会汇总三个平台的安装包、更新清单和差分文件，推送到 `main` 不会触发发版。

## 许可

本仓库中的 OwnDsh 补丁、构建脚本、资源和文档采用 MIT 许可证。构建时拉取的官方 Harness 与随包携带的第三方依赖仍按各自许可证执行，发布包会保留官方许可证与第三方依赖声明。
