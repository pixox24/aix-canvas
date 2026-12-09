# Aix画布

独立、无登录、零数据库的 **Local-First AI 节点画布工作台**。基于 Next.js 15 App Router、ReactFlow (`@xyflow/react`)、浏览器 IndexedDB 本地持久化引擎与 **Vercel AI SDK (`ai` + `@ai-sdk/*`)** 多模态 Provider Gateway 构建。

---

## 核心特性

- **开箱即用，零数据库部署**：无登录墙、无需配置 PostgreSQL / Redis / OSS；全部画板项目、节点快照、高清图片 Blob 与本地配置持久化在浏览器 IndexedDB（`ooxoo_canvas_studio_v1`）。
- **10 类完整工作流节点**：
  - 文本与提示词：`TextNode`（支持中英互译）、`PromptGeneratorNode`（提示词扩写）、`ImageToPromptNode`（多模态图生词）
  - 图像资产与修图：`UploadedImageNode`（多图图栈、切分、标注）、`ImageToolsNode`（纯前端裁剪、调色、画笔、拼接、缩放）
  - 图像生成与变换：`ImageFrameNode` / `ImageGeneratorNode`（文生图）、`ImageEditNode`（多图参考改图）、`ImageUpscaleNode`（高清放大）、`BackgroundRemovalNode`（智能抠图）
- **画板管理与便携离线迁移**：
  - 首页支持画板列表、新建、重命名、复制、删除、自定义封面；
  - 支持导出 **`.canvas.bundle.json`（含内嵌图片的完整离线便携包）** 与 **`.canvas.json`（纯结构）**，跨设备或清空缓存后一键导入无损还原。
- **纯本地 IndexedDB 素材库**：
  - 画布内上传、修图输出与 AI 生成结果自动沉淀到本地素材库，支持按来源筛选、关键词搜索、时间轴分组、高清预览、删除与一键插入画布（共享底层 Blob，零冗余拷贝）。
- **基于 Vercel AI SDK 的多模态 Provider 架构（`.env` + BYOK 双轨）**：
  - 预装 6 大官方 Provider：`@ai-sdk/openai`、`@ai-sdk/google`、`@ai-sdk/anthropic`、`@ai-sdk/fal`、`@ai-sdk/replicate`、`@ai-sdk/openai-compatible`（覆盖 OpenRouter、SiliconFlow、DeepSeek、Ollama 及任意兼容中转站）。
  - 服务端 `.env` 提供默认凭证（密钥永不下发前端），前端「AI 设置」弹窗支持 BYOK 本地覆盖、连通性测试与自定义 Model ID 热添加，保存即刻生效。

---

## 快速启动

```bash
npm install
npm run dev
```

默认绑定本机回环地址 `http://127.0.0.1:3000`（`http://localhost:3000` 亦可访问；如端口被占用可运行 `npm run dev -- -p 3010`；如需开放局域网访问请显式传入 `-H 0.0.0.0` 并建议在 `.env.local` 配置 `OOXOO_ACCESS_TOKEN`）。

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器（输出至 `.next`） |
| `npm run build` | 生产构建（隔离输出至 `.next-build`，不干扰运行中的 `dev`） |
| `npm run start` | 启动生产服务（读取 `.next-build`） |
| `npm run typecheck` | 严格 TypeScript 类型检查 |
| `npm run lint` | ESLint 检查 |
| `npm test` | 运行全量单元测试 |
| `npm run clean` | 清理 `.next` / `.next-dev` / `.next-build` 缓存目录 |

---

## AI Provider 配置指南

支持两种方式（可同时使用，**本地 BYOK 优先于 `.env`**）：

### 方式 1：前端弹窗 BYOK（推荐个人使用）
1. 点击首页或编辑器右上角 **「配置 AI 模型 / AI 设置」**。
2. 选择任意服务商填入 API Key（以及可选 Base URL，OpenAI Compatible 需填 Base URL，内置 OpenRouter / SiliconFlow / DeepSeek / Ollama 快捷预设）。
3. 点击 **「测试连通性」** 验证凭证后点 **「保存配置」**，全部画布节点下拉菜单立即热更新。

### 方式 2：服务端 `.env` 默认配置（适合团队/自部署）
复制 `.env.example` 为 `.env.local` 并按需填写：

```bash
cp .env.example .env.local
```

> 如需通过自定义 Base URL 连接本机服务（如 `http://127.0.0.1:11434/v1` Ollama），请在 `.env.local` 显式开启：
> ```env
> ALLOW_LOCAL_PROVIDER_URLS=true
> ```
> 默认情况下 `lib/ai/ssrf-guard.ts` 会拦截全部私有/回环/元数据网段地址以确保代理安全。

---

## 扩展指南：接入更多模型与 Provider

1. **零代码新增任意模型**：在「AI 设置」弹窗底部「自定义模型」区输入 Model ID 并勾选对应能力（`文本/提示词`、`图生词`、`文生图`、`改图`、`高清放大`、`智能抠图`）即可立刻在画布中使用。
2. **新增新的内置 `@ai-sdk/*` Provider**：
   - 安装官方包（如 `npm i @ai-sdk/xai`）；
   - 在 `lib/ai/types.ts` 的 `AI_PROVIDER_IDS` 与 `lib/ai/catalog.ts` 的 `AI_PROVIDER_DEFINITIONS` / `BUILTIN_AI_MODELS` 中补充声明；
   - 在 `lib/ai/registry.ts` 的 `resolveDynamicLanguageModel` / `resolveDynamicImageModel` 中挂入对应 factory。
3. **扩展更多模态（视频 / 语音 / 转写）**：直接复用 `lib/ai/registry.ts` 与 `ai` 内置的 `experimental_generateVideo`、`generateSpeech`、`experimental_transcribe` 即可。

---

## 项目目录概览

> **更新历史规范**：项目根目录的 `CHANGELOG.md` 驱动页面右上角「更新历史」弹窗，每次新增功能、优化体验或修复 Bug 均需在 `CHANGELOG.md` 顶部追加记录。

```text
aix-canvas/
├── CHANGELOG.md                        # 版本更新记录数据源（右上角「更新历史」实时读取）
├── app/
│   ├── page.tsx                        # 画布项目管理首页（/）
│   ├── editor/page.tsx                 # 画布编辑器主入口（/editor）
│   └── api/
│       ├── health/route.ts             # 健康检查
│       └── ai/                         # 无状态 Vercel AI SDK 代理层
│           ├── config/route.ts         # 返回 .env 脱敏状态
│           ├── text/route.ts           # generateText（提示词/翻译/图生词）
│           ├── image/route.ts          # generateImage（生图/改图/放大/抠图）
│           └── test/route.ts           # 连通性与鉴权测试
├── components/
│   ├── canvas-space/                   # 画布核心、10 类节点与本地素材库
│   ├── settings/ProviderSettingsModal.tsx # BYOK 与自定义模型设置弹窗
│   ├── layout/                         # 独立全屏 PageShell 与 Toaster
│   └── ui/                             # 精简共享 UI 原语与图标
├── lib/
│   ├── local-store/                    # IndexedDB 引擎（projects/snapshots/media_blobs/settings/drafts）与便携导入导出
│   ├── ai/                             # Vercel AI SDK 动态 Registry、模型目录、SSRF 防护与执行器
│   └── canvas-space/                   # 画布几何、布局、图栈、分组、连线规则等纯逻辑
└── tests/                              # 核心算法、IndexedDB 引擎、素材库与 AI Gateway 单元测试
```
