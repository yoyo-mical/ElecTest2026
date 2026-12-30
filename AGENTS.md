# ElecTest2026 开发交接

- GitHub `origin/master` 是 Windows 本地和 Codex 云端的共享源码基线。试用包的独立公开下载区固定为 `yoyo-mical/mycode` 仓库的 `electest-downloads` 分支（不是本源码仓库的任何分支）。尽量在两端交替开发，避免同时修改同一功能或文件。
- 开工先执行 `git status --short --branch`、`git branch --show-current`、`git log -1 --oneline`、`git fetch origin`，再以 `git log --left-right --oneline HEAD...origin/master` 查看双方提交。若在 `master`、工作区干净，且本地可以快进，执行 `git merge --ff-only origin/master`。若有未提交改动、工作分支或分叉，先检查并保留本地检查点，再整合远端提交。禁止强制覆盖、强制推送或硬重置来处理交接。
- 每完成一个可验证的功能，更新 [开发进度](docs/DEVELOPMENT-HANDOFF.md)，记录改动、测试结果、待办和下一步，再一并提交。桌面功能按 [桌面版更新清单](docs/DESKTOP-UPDATE-TRACKER.md) 的既有流程登记。
- 切换环境前检查提交内容及 `git status`。确认可共享的提交按当次授权推送到 GitHub，交接中写明分支和提交。安装包、私钥、授权名单、真实项目数据、厂商二进制、机器专属配置和未经确认可公开的文件留在各自环境。只暂存经检查的文件。
- Windows 入口为 `ElecTest2026.sln`，应用目标为 .NET Framework 4.8 / x86。遵循 [Windows 构建说明](docs/WEBVIEW-INTEGRATION.md) 和 [真实 SDK 构建记录](docs/REAL-SDK-TEST-BUILD.md)。生产构建使用真实厂商依赖。分开记录 Windows 启动、授权通过和实机验收结果。连接或操作真实设备前，确认本次任务已获授权。

## Windows 安装包发布（本地 Windows 与 Codex 云端统一）

- 源码仓库 `yoyo-mical/ElecTest2026` 按私有模式管理，开发基线始终为 `master`；不要为下载安装包更改源码仓库的可见性。
- 获得发布授权后，将经检查的 Windows x86 ZIP、对应 `.sha256` 和版本说明发布到公开仓库 `yoyo-mical/mycode` 的 `electest-downloads` 分支，保留版本化文件名。不要将新版包发布到本源码仓库的 `desktop-downloads`、`master` 或其他分支。
- 公开发布仅包含获准对外分发的成品；不推送源代码、原始资料、签发私钥、真实授权名单或未经确认可公开的配置与厂商依赖。真实厂商 DLL 需确认分发许可，不能确认时停止公开上传并报告。
- 发布后从无 GitHub 登录的环境实际下载，核对文件字节数和 SHA-256 与本地包一致，再向用户交付可复制的 `https://raw.githubusercontent.com/yoyo-mical/mycode/electest-downloads/<版本化ZIP文件名>` 下载链接。验证失败不可称发布成功，不得以公开源码仓库作为替代方案。
