# Google Ultra Hub · 谷歌全家桶桌面中控台

专为 **Google AI Ultra（5x / 20x）** 订阅用户打造的 Windows 桌面中控台（**方案 B**：精简桌面中控台 + Chrome 独立 App 窗口 + 本地桌面软件一键联动 + Gemini AI 新动态雷达 + GitHub 双层自动更新）。

## 核心功能

1. **谷歌全家桶聚合 & 自由开关**
   - 涵盖 30+ 谷歌核心产品与 Ultra 专属权益（日常 AI、编程与算力、影视与 3D 创作、Workspace 办公、影音生活、会员与家庭）。
   - 支持自由隐藏不用的产品、收藏置顶、按 `Ctrl+K` 瞬时搜索，以及自由添加任意本地 `.exe` 或网页工具。
2. **本地软件自动识别 + 混合双模式启动**
   - 启动时自动扫描 Windows 安装路径与开始菜单快捷方式，自动关联 **Antigravity**、**Antigravity IDE**、**Gemini 桌面客户端**、**Google Drive 桌面版**、**Android Studio** 等。
   - **混合工具（如 Gemini、Google Drive）** 支持卡片上直接一键切换「启动本地客户端」或「Chrome 独立 App 窗网页版」。
   - **网页工具** 默认调用本机 Chrome `--app=` 独立窗口打开，免重新登录、无谷歌风控、完整保留你的 Chrome 插件和代理设置，支持自由切换 Chrome Profile（账号配置文件）。
3. **谷歌官方新动态 AI 雷达**
   - 定时抓取 Google Blog（AI / Gemini / Google One / Chrome / Workspace）、DeepMind、Google Developers、YouTube 官方 RSS/Atom 源。
   - 接入你 **Ultra 赠送的 Gemini API 额度**，自动翻译成中文并提炼「是什么 / 与 Ultra 有何关系 / 建议动作」，新动态命中级别时弹出 Windows 桌面通知。
4. **每月 Ultra 福利防漏打卡**
   - 一览 Ultra 5x 与 20x 资源配额，按月打卡提醒领取 AI Studio 每月 \$40/\$100 额度、Flow 10k/25k 积分、Colab GPU 单元、YouTube Premium 家庭版及 20TB/30TB 家庭共享。
5. **双层 GitHub 自动更新**
   - **目录热更新**：从你的 GitHub 仓库实时同步 `catalog/catalog.json`，谷歌出新产品或改名时**无需重装软件**即可自动上线并标记 `NEW`（同时保留你自定义的软件与隐藏设置）。
   - **软件本体自动升级**：通过 GitHub Releases + `electron-updater` 一键下载并重启更新 `.exe`。

## 本地开发与打包

```bash
# 安装依赖
npm install

# 生成图标资源
npm run generate:icons

# 启动开发模式
npm run dev

# 运行冒烟测试（验证本地软件扫描、RSS/Atom 解析、目录热更新合并）
npm run test:smoke

# 打包为 Windows 安装包与绿色免安装版（输出至 release/ 目录）
npm run dist:win
```

## 接入你的 GitHub 自动更新仓库

1. 将本项目推送到你的 GitHub 仓库（例如 `yourname/google-ultra-hub`）。
2. 在软件内「**设置与更新 → GitHub 自动更新中心**」填写你的 `GitHub 用户名/仓库名` 和分支（默认 `main`）。
3. 如需让 `.exe` 安装包也能一键发布新版本：
   - 修改 `package.json` 中 `build.publish` 的 `owner` 和 `repo` 为你的仓库信息。
   - 推送 Git tag（例如 `git tag v1.0.1 && git push origin v1.0.1`），仓库自带的 `.github/workflows/release.yml` 会自动在云端编译 Windows 安装包并生成 `latest.yml` 发布到 GitHub Releases。
4. 如需给软件热更新增加谷歌新工具：直接编辑 GitHub 仓库里的 `catalog/catalog.json` 并提升 `catalogVersion` 即可，桌面端会自动拉取并提醒。

## 填入 Gemini API Key（使用 Ultra 赠送的每月额度）

1. 打开 [Google AI Studio](https://aistudio.google.com/) 领取每月的 Google Cloud / Gemini API 抵扣金并创建 API Key。
2. 在软件内「**设置与更新 → Gemini API 智能雷达**」粘贴 Key，点击「**测试并拉取模型列表**」，选择推荐模型（如 `gemini-3.8-flash`）并保存。API Key 使用 Windows 系统级 DPAPI (`safeStorage`) 本地加密存储。
