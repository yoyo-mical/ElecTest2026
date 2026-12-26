# 开发进度

本文件随源码同步，记录可接续的改动、验证结果和待办。交接流程见 [AGENTS.md](../AGENTS.md)。

## Windows 环境初始化

- 源码基线为 `origin/master` 的 `cbf34f69b3301c5accb39ad3680407b097b537a5`（`Default to Glass and initialize the serial journal`）。本次变更包括交接文档和 Web 资源的 Git 检出规则。
- Windows 已验证 Visual Studio 2022 MSBuild、.NET Framework 4.8 开发包、WebView2 Runtime 和项目锁定的 NuGet 依赖。`ElecTest2026.sln` 的 `Debug|Any CPU` 和 `Release|Any CPU` 均编译成功，主程序集输出为 x86。Debug 有 8 个警告，Release 有 33 个警告，均为现有 C# 代码警告。
- 编译使用本机原厂 Admesy 和 CASDK2Net。该机没有注册 CA200 1.1 的 32 位类型库，本地 MSBuild 配置直接读取原厂 CA200Srvr.dll 的类型库，生成互操作程序集并复制原厂运行 DLL。相应的 SDK 位置和构建配置保存在本机。用 Visual Studio 的 MSBuild 和 `/restore /p:RestorePackagesConfig=true` 可还原 `packages.config` 依赖。
- Windows 上自动检出 CRLF 曾触发 Web 完整性检查。`.gitattributes` 现在固定 `Testplan/Web/` 文本资源使用 LF，与既有完整性清单匹配。已检出的工作区如仍留有 CRLF，先确认该目录没有改动，再重新检出这些资源。
- Release 无仪器启动已验证。程序以 x86 运行，通过 Web 资源校验，初始化 WebView2 并加载本地 `https://electest.local/index.html`，随后正常退出。此次使用空授权路径和独立 WebView2 缓存，未加载正式授权名单或操作设备。
- 真机待办：用正式授权和原厂驱动环境验证授权通过、CA200 COM 激活及对应设备功能，需要单独安排。现有 VC++ x86 运行库已核对。
- 接续时先比较本地与 `origin/master` 新增的提交，再决定快进或保留检查点后整合。Windows 下可从解决方案继续编译。云端验证请明确记录环境和实际覆盖范围。
