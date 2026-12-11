# Aix画布 更新历史（Changelog）

> **维护规范**：本项目右上角「更新历史」弹窗直接读取本文件（`CHANGELOG.md`）。**每次新增功能、体验优化或修复 Bug，都必须在本文件顶部追加一条结构化更新记录**（格式：`## [vX.Y.Z] · YYYY-MM-DD — 版本标题`，下分 `### ✨ 新功能`、`### ⚡ 体验优化`、`### 🐛 Bug 修复`）。

## [v0.5.2] · 2026-12-10 — 适配 Vercel 生产部署与跨站 iframe 嵌入

### ⚡ 体验优化
- **放行 fluxstar.io iframe 嵌入试玩**：扩展 `Content-Security-Policy` 的 `frame-ancestors` 策略允许 `fluxstar.io` 家族域名（`https://lifenghua.fluxstar.io` 及 `https://*.fluxstar.io`）通过 iframe 嵌入。
- **放行个人站 iframe 嵌入试玩**：将 `Content-Security-Policy` 中的 `frame-ancestors` 精确更新为允许个人站与本地开发域名嵌入，并移除强制拦截跨域 iframe 的 `X-Frame-Options: SAMEORIGIN`，同时保留其余安全响应头。
- **Vercel 纯 BYOK 生产构建兼容**：在 `next.config.mjs` 中为 Vercel 构建环境自动回落至默认 `.next` 输出目录，新增 `.vercelignore` 排除本地环境与构建缓存文件，确保纯浏览器 BYOK 模式零密钥泄露部署。

## [v0.5.1] · 2026-12-09 — 修复 AI 图像编辑下游结果节点误显示原图

### 🐛 Bug 修复
- **修复 `AI 图像编辑` 完成后下游 `Edited Image` 节点回退显示原图的问题**：此前本地上传原图到 `AI 图像编辑` 时会将原图写入 `imageSrc` / `preview`，而编辑完成仅更新了 `image` 字段；当下游 `ImageFrameNode` 挂载同步时，`getCanvasImageOutputs` 误走图栈解析并优先读取了旧的 `imageSrc` 导致覆盖成原图。现已彻底分离输入原图字段（`sourceImage` / `sourceImages`）与编辑输出字段（同步更新 `image` / `preview` / `imageSrc`），并修复 `run-modes.ts` 对非图栈节点的输出优先级，确保新任务与历史已保存画板均准确传递编辑成图。

## [v0.5.0] · 2026-12-09 — Phase 1 手感速赢包 & 更新历史系统

### ✨ 新功能
- **右上角「更新历史」中心**：在画板主页与画布编辑器右上角新增「更新历史」入口，实时读取项目根目录 `CHANGELOG.md` 展示迭代时间线与完整画布功能总览。
- **DAG 同层并发调度 & 全局任务队列**：升级拓扑运行引擎支持无依赖分支同层并行执行（并发上限 3），并在编辑器右上角新增「一键运行全图」与实时任务进度条（支持一键全部中止）。
- **文本/视觉节点流式输出（Streaming）**：`/api/ai/text` 升级支持 Vercel AI SDK `streamText` NDJSON 流式推送，提示词扩写、反推提示词与文本翻译支持在节点内逐字实时呈现。
- **大画布效率工具套件**：新增可折叠 **MiniMap 小地图**、**`⌘K / Tab` 全局命令面板**（快速添加节点、搜索跳转已有节点、执行画布动作）、**一键自动整理布局（Auto-Layout）**、**便签注释节点（Sticky Note）** 与 **`?` 快捷键速查浮窗**（补全 `⌘A`、`⌘G`、`⌘Enter`、`F`）。
- **Seed 复现与生成参数控制**：在图像生成/编辑属性中补充 `Seed` 随机种子（支持随机骰子与锁定）、质量档位与负向提示词参数并透传至后端执行器。
- **Provider 一键拉取可用模型列表**：新增 `/api/ai/models` 探测接口与 AI 设置内「一键拉取模型」搜索勾选体验，无需手动输入复杂 Model ID。

### ⚡ 体验优化
- **右侧属性面板全量汉化与扩展**：完整汉化 `RightPanel` 标签文案，扩展支持画布内所有节点类型选中检查与编辑，为 `slider` 参数提供真实滑块交互。
- **内置模型目录焕新**：补充 `GPT-5.2`、`GPT Image 1.5`、`Gemini 3.1 Flash Image`、`Claude Sonnet 4.6`、`FLUX 2 Pro`、`FLUX Kontext Max`、`Ideogram v3`、`Recraft v3` 等主流模型。
- **代理 Fake-IP 报错友好化**：SSRF 防护专门识别 Clash/Surge TUN Fake-IP 网段（`198.18.0.0/15`），返回清晰的中文成因说明与解决指引。

### 🐛 Bug 修复
- 修复多节点并发执行时 `withActiveRunOutputs` 共享上下文栈按 LIFO 出栈可能导致乱序清理的边界隐患，改为按引用精确移除。

## [v0.4.0] · 2026-12-08 — 10 套预制工作流模板与高定流光卡片

### ✨ 新功能
- **10 套全能通用工作流模板**：覆盖灵感扩写文生图、四宫格概念超分、电商抠图换景、反推同风裂变、双图创意融合、人像精修换景、3:4+16:9 双画幅海报、老照片修复放大、IP 角色三视图立绘、风格迁移二次创作。
- **高定暗黑视觉封面与微流光卡片**：为全部 10 套模板配置暗黑影棚风 16:9 视觉封面、底部悬浮极简节点拓扑条与 Hover 极简银白巡航流光边框动画。
- **双端智能画廊布局**：主页支持分类筛选与单行横向画廊 / 5 列全展切换；编辑器空白页默认精选 6 套并支持一键展开全部 10 套。

### ⚡ 体验优化
- 启用本机 `.env.local` 中 `ALLOW_LOCAL_PROVIDER_URLS=true` 支持代理 TUN Fake-IP 环境下顺畅直连 Google Gemini 等上游 API。

## [v0.3.0] · 2026-12-08 — 品牌升级为「Aix画布」与极简几何 Logo

### ✨ 新功能
- **全新品牌与极简 Logo**：项目正式更名为 **Aix画布**（目录 `aix-canvas`），采用极简黑白折线 `A` + 画布锚点几何徽标（方案 1），落地至画板主页左上角、编辑器左上角（点击返回主页，窄屏自动收敛为纯图标）以及全局 `icon.svg` Favicon。

### ⚡ 体验优化
- 保留原有浏览器 IndexedDB 存储键（`ooxoo_canvas_studio_v1`），保证历史本地画板数据与素材库零丢失平滑过渡。

## [v0.2.0] · 2026-12-04 — Local-First 架构加固与多模态 AI 网关

### ✨ 新功能
- **纯本地 IndexedDB 存储引擎与便携迁移**：支持 `.canvas.zip` 流式二进制打包导出与无损还原、本地素材库时间轴管理与缩略图 LOD 分级加载。
- **Vercel AI SDK 多 Provider BYOK 网关**：支持 OpenAI、Google Gemini、Anthropic、Fal、Replicate 与 OpenAI Compatible（OpenRouter / SiliconFlow / DeepSeek / Ollama）双轨鉴权。
- **安全与工程测试基线**：内置 SSRF/DNS Rebinding 防护、CSRF/Origin 校验、ZIP-Slip 与 SVG XSS 防护，建立 200+ 项自动化单元测试。
