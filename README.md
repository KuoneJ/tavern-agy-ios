# 酒馆 iOS（AGY-Tavern 基础版）

以开源项目 [AGY-Tavern](https://github.com/qq836629074/AGY-Tavern)（MIT，作者 qq836629074）
为基础的 iOS App：App 内嵌 CPython（BeeWare Python.xcframework）在手机本地跑 AGY-Tavern
原版 Python 后端（127.0.0.1），WKWebView 打开其 Web UI，功能与 PC/安卓版一致
（ST 角色卡、世界书、Galgame 舞台、语音库、小说工坊、API 直连流式等）。

在此基础上补齐：
- **MiniMax 仅对白语音**：右下 🎙 面板填 Key、选国内/国际站、按音色描述生成并绑定角色音色；
  消息旁 🎙 只朗读引号内对白，不读旁白/动作。
- **MVU 状态栏**：AI 回复中的 `<UpdateVariable>` / `_.set()` / `_.add()` 自动解析，
  面板里以进度条/开关呈现（AGY 原有图鉴/状态系统保留）。

## 方案说明（为什么不用 Briefcase / PythonKit）
- Briefcase 面向 Toga 原生 UI 应用，会重构工程结构，与「原样跑 Web UI」目标不合。
- PythonKit 只是 Swift↔Python 桥，仍需 BeeWare 框架提供运行时，多一层依赖。
- 本方案：SwiftUI + WKWebView + BeeWare CPython C API 直接初始化，
  与安卓版 Chaquopy 内嵌 Python 的组织方式对应，改动最小、功能最完整。

## 数据与升级
- 存档、角色卡、世界书、API Key 存在 App 沙盒 `Documents/agy_tavern_home/`，
  覆盖安装新版不丢数据；「文件」App 里也能看到（已开文件共享）。
- 首次启动自动把内置默认数据种入 Documents；之后只补缺失的默认文件，绝不覆盖你的存档。

## 打包 IPA（无需 Mac）
1. GitHub 建一个仓库（私有即可），把本目录全部内容上传，
   **注意 `.github` 文件夹要一起传**（网页上传容易漏，建议用 git push）。
2. 仓库 → Actions → 「Build IPA (unsigned, SideStore)」→ Run workflow
   （push 到 main 也会自动跑）。CI 会自动拉取 AGY-Tavern 源码（锁定 commit）、
   下载 BeeWare CPython、组装资源、云端 macOS 编译未签名 IPA，约 10–20 分钟。
3. 构建完成 → Artifacts 下载 `tavern-agy-ipa`，解压得 `tavern-agy.ipa`。

## 安装到 iPhone（SideStore 自签）
1. 手机装 SideStore（按其官网指引，需一次电脑/配对文件初始化，之后纯手机续签）。
2. SideStore 里用自己的 Apple ID 登录 → 导入 `tavern-agy.ipa` 安装。
3. 免费 Apple ID 签名有效期 7 天，SideStore 可自动续签（保持同一 Wi-Fi/VPN 条件按其说明）。
4. 首次打开酒馆：在 AGY 设置里填聊天 API（DeepSeek 等）；
   点右下 🎙 填 MiniMax Key 并绑定角色音色。

## 出处与协议
- AGY-Tavern © qq836629074，MIT License；CI 打包时其 LICENSE 随源码一并打入 App。
- BeeWare Python-Apple-support（PSF License）。
- 本仓库的 iOS 壳、overlay 脚本与打包配置为新增代码。

## 未验证点（如实说明）
- 开发环境为 Linux，无 Xcode：Swift 未本地编译、真机未联调。
  首次云端打包如报错，把 Actions 日志发回即可修。
- BeeWare 3.13-b13 的 tarball 命名/目录布局按其发布规范编写，
  若上游改版需同步改 workflow 里的 `BEEWARE_TAG/BEEWARE_TARBALL`。
- MiniMax 接口按其公开 API（t2a_v2 / voice_design）编写，未用真实 Key 联调。
