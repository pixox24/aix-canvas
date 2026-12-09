<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Aix画布 — 零数据库、无登录墙的 Local-First AI 节点画布工作台，支持 DAG 同层并发执行、流式提示词扩写与 IndexedDB 离线持久化" />
</p>

<p align="center">
  <a href="#30-秒快速启动"><strong>快速启动</strong></a>
  &nbsp;·&nbsp;
  <a href="#预制工作流模板"><strong>10 套预制模板</strong></a>
  &nbsp;·&nbsp;
  <a href="#内置节点与画布效率"><strong>10 类工作流节点</strong></a>
  &nbsp;·&nbsp;
  <a href="#系统架构与安全基线"><strong>系统架构</strong></a>
  &nbsp;·&nbsp;
  <a href="#ai-provider-配置指南"><strong>AI 模型配置</strong></a>
  &nbsp;·&nbsp;
  <a href="./CHANGELOG.md"><strong>更新历史 (v0.5.1)</strong></a>
</p>

---

## 预制工作流模板

打开即用 **10 套覆盖生图创作、商业电商与视觉精修的预制工作流**，点击卡片一键展开完整节点拓扑，填入提示词或上传参考图即可直接出图。

<p align="center">
  <img src="./assets/readme/showcase-templates.webp" width="100%" alt="Aix画布内置 10 套预制工作流模板展示墙，涵盖电影感文生图、四宫格 4K 超分、电商抠图换景、参考图反推裂变、双图创意融合、人像精修换景、双画幅封面海报、老照片修复、IP 角色三视图与风格迁移" />
</p>

<details>
<summary>查看全部 10 套预制工作流节点链路说明</summary>

| 分类 | 模板名称 | 节点数 | 工作流拓扑 |
| --- | --- | :---: | --- |
| 生图创作 | **灵感扩写 · 电影感文生图** | 3 | `文本灵感` → `提示词扩写` → `AI 生图` |
| 生图创作 | **四宫格概念板 · 4K 超分** | 3 | `概念词` → `四宫格生图` → `4K 超分` |
| 商业电商 | **电商商品抠图 · 场景融合** | 4 | `商品图` → `智能抠图` → `场景改图` → `4K 超分` |
| 生图创作 | **参考图反推 · 同风格裂变** | 4 | `参考图` → `反推提示词` → `提示词扩写` → `批量裂变生图` |
| 商业电商 | **双图创意融合 · 多参考合成** | 4 | `主体参考图` + `场景/材质图` + `融合指令` → `AI 图像编辑` |
| 视觉精修 | **人像精修 · 换景与透明抠图** | 4 | `人像原图` → `反推 / AI 改图` → `智能抠图` |
| 商业电商 | **双画幅封面海报 · 同步出图** | 4 | `主题文案` → `提示词扩写` → `3:4 竖版` ∥ `16:9 横版`（同层并行） |
| 视觉精修 | **老照片 / 低清图 · 精修放大** | 4 | `原图` → `图像工具精裁` → `AI 细节修复` → `4K 超分` |
| 生图创作 | **IP 角色三视图 · 透明立绘** | 4 | `角色设定` → `三视图生成` → `智能抠图` → `4K 超分` |
| 视觉精修 | **风格迁移 · 二次创作闭环** | 5 | `主体图` + `风格图` → `反推风格` → `AI 重绘` → `图像精裁` |

</details>

---

## 为什么选择 Aix画布

- **真正 Local-First，零数据库零登录墙**：无需部署 PostgreSQL、Redis 或对象存储，全部画板项目、节点快照、原图/缩略图 Blob 与本地素材库均保存在浏览器 IndexedDB（`ooxoo_canvas_studio_v1`），并支持导出 **`.canvas.zip`** 流式二进制离线便携包，跨设备无损迁移。
- **DAG 同层并发执行与流式输出**：点击右上角「运行全图」后，引擎按拓扑层级自动识别无依赖分支并同层并行调度（并发上限 3，支持实时任务队列与一键中止）；文本扩写、反推提示词与翻译通过 `streamText` NDJSON 逐字实时输出。
- **大画布效率套件**：内置 **`⌘K / Tab` 全局命令面板**（快速添节点、搜节点跳转、触发画布动作）、可折叠 **MiniMap 小地图**、**一键自动整理布局**、**便签注释节点**、**`?` 快捷键速查** 以及 Seed 随机种子复现与负向提示词控制。
- **6 大多模态模型生态即插即用**：基于 **Vercel AI SDK**（`ai` + `@ai-sdk/*`）预装 OpenAI、Google Gemini、Anthropic、Fal.ai、Replicate 与 OpenAI Compatible（覆盖 OpenRouter、SiliconFlow、DeepSeek、Ollama 及任意中转站），支持 **BYOK 浏览器热配置** 与 **一键拉取可用模型列表**。

---

## 30 秒快速启动

环境要求：**Node.js 18.18+**（推荐 Node 20 / 22）与 npm。

```bash
git clone https://github.com/pixox24/aix-canvas.git
cd aix-canvas
npm install
npm run dev
```

启动后按以下 3 步完成首次出图：

1. 浏览器访问 `http://127.0.0.1:3000`（默认绑定本机回环地址；如端口冲突可运行 `npm run dev -- -p 3010`）。
2. 点击页面右上角 **「配置 AI 模型」**，选择任意已有的服务商填入 API Key（可点击「一键拉取模型」自动发现可用模型），测试连通后保存。
3. 在首页任选一张 **预制工作流模板** 进入画布，点击节点或右上角 **「运行」**，成图将自动沉淀至左侧 **本地素材库**。

> **网络代理 / 本机 Ollama 提示**：如开启 Clash / Surge 等 TUN Fake-IP 代理（解析到 `198.18.0.0/15`）或需直连本机 `http://127.0.0.1:11434/v1`（Ollama），请复制 `.env.example` 为 `.env.local` 并设置 `ALLOW_LOCAL_PROVIDER_URLS=true` 后重启服务。如需局域网访问请显式传 `-H 0.0.0.0` 并配置 `OOXOO_ACCESS_TOKEN`。

---

## 系统架构与安全基线

<p align="center">
  <img src="./assets/readme/architecture-dag.svg" width="100%" alt="Aix画布三层架构图：浏览器本地 ReactFlow DAG 引擎与 IndexedDB 离线存储，连接 Next.js 无状态安全代理网关（BYOK/env 双轨鉴权与 SSRF/CSRF 防护），最终通过 Vercel AI SDK 调用 6 大多模态模型服务商" />
</p>

- **密钥隔离**：浏览器 BYOK 配置优先于服务端 `.env.local`；服务端凭证仅在 Next.js API Route 内生效，永不下发前端。
- **内置防护**：请求代理层默认开启 SSRF / DNS Rebinding 防护（含 Fake-IP 中文排查提示）、Origin / CSRF 校验、ZIP-Slip 路径穿越与 SVG XSS 清洗，全仓库配套 **221 项自动化单元测试**。

---

## 内置节点与画布效率

### 10 类内置节点

| 类别 | 节点名称 | 核心能力 |
| --- | --- | --- |
| **输入与素材** | `文本输入` · `图片素材` | 编写/中英互译提示词；支持多图图栈、切分与参考标注 |
| **AI 生成** | `AI 文生图` · `提示词扩写` | 批量文生图（多画幅比例、Seed 锁定、质量档位）；流式扩写分镜提示词 |
| **编辑与增强** | `AI 图像编辑` · `图像工具` · `高清放大` · `智能抠图` | 多图参考融合与局部改图（支持原图/成图对比）；纯前端裁剪旋转调色；2K/4K 超分；一键透明去背 |
| **视觉工具** | `反推提示词` · `便签注释` | 多模态识图流式提取构图与光影词；画布自由标注分镜脚本与工作流备注 |

<sub>注：节点菜单中另已预留 `AI 视频生成` 扩展位，便于后续无缝接入图生视频工作流。</sub>

### 高频快捷键

| 快捷键 | 操作 | 快捷键 | 操作 |
| --- | --- | --- | --- |
| `⌘K` / `Tab` | 打开全局命令面板（添节点 / 搜节点 / 整理布局） | `⌘Enter` | 运行当前选中节点 |
| `⌘A` | 全选画布节点 | `⌘G` | 将选中节点打组 |
| `F` | 视图自适应聚焦全部或选中节点 | `?` | 打开快捷键速查浮窗 |

---

## AI Provider 配置指南

支持 **前端 BYOK** 与 **服务端 `.env.local`** 双轨共存，本地 BYOK 优先：

1. **个人本地使用（推荐 BYOK）**：点击右上角 **「配置 AI 模型 / AI 设置」** → 填入 API Key（OpenAI Compatible 可一键套用 OpenRouter / SiliconFlow / DeepSeek / Ollama 预设）→ 点击 **「一键拉取模型」** 或测试连通性 → 保存即刻生效。
2. **团队 / 自部署默认凭证（`.env.local`）**：执行 `cp .env.example .env.local` 按需填入对应 Provider Key，重启服务即可为所有访问者提供无感知的默认通道。

<details>
<summary>常用开发命令、扩展新模型 / Provider 指南与项目目录结构</summary>

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动本地开发服务（默认 `http://127.0.0.1:3000`，输出至 `.next`） |
| `npm run build` | 生产构建（隔离输出至 `.next-build`，不干扰运行中的 `dev`） |
| `npm run start` | 启动生产服务（读取 `.next-build`） |
| `npm run typecheck` | 严格 TypeScript 类型检查 |
| `npm run lint` | ESLint 代码规范检查 |
| `npm test` | 运行全量单元测试（`node --test --import tsx`） |
| `npm run clean` | 清理 `.next` / `.next-dev` / `.next-build` 缓存目录 |

### 零代码 / 代码级扩展模型

- **零代码热添加**：在「AI 设置」弹窗底部使用「一键拉取模型」或手动输入 Model ID 并勾选能力标签（文本/视觉/文生图/改图/高清放大/智能抠图），保存后全画布节点下拉框立即可选。
- **新增内置 `@ai-sdk/*` Provider**：
  1. 安装对应包（如 `npm i @ai-sdk/xai`）；
  2. 在 `lib/ai/types.ts`（`AI_PROVIDER_IDS`）与 `lib/ai/catalog.ts`（`AI_PROVIDER_DEFINITIONS` / `BUILTIN_AI_MODELS`）补充声明；
  3. 在 `lib/ai/registry.ts` 的 `resolveDynamicLanguageModel` / `resolveDynamicImageModel` 挂载 factory。

### 项目目录概览

```text
aix-canvas/
├── CHANGELOG.md                           # 版本迭代数据源（页面右上角「更新历史」实时读取）
├── assets/readme/                         # README 专属视觉模块（SVG 主视觉 / 架构图 / 模板墙）
├── public/templates/                      # 10 套预制工作流暗黑影棚风 16:9 封面资源
├── app/
│   ├── page.tsx                           # 画板管理首页与模板画廊（/）
│   ├── editor/page.tsx                    # 无限画布编辑器主入口（/editor）
│   └── api/
│       ├── health/route.ts                # 健康检查
│       ├── changelog/route.ts             # 解析并返回根目录 CHANGELOG.md
│       └── ai/                            # 无状态 Vercel AI SDK 代理层
│           ├── config/route.ts            # 返回 .env 脱敏可用状态
│           ├── models/route.ts            # 一键探测 Provider 可用模型列表
│           ├── text/route.ts              # streamText NDJSON 流式文本/视觉接口
│           ├── image/route.ts             # 文生图 / 改图 / 放大 / 抠图接口
│           └── test/route.ts              # 凭证连通性测试
├── components/
│   ├── canvas-space/                      # 画布核心、10 类节点、命令面板、模板画廊与本地素材库
│   ├── settings/ProviderSettingsModal.tsx # BYOK 凭证配置与一键拉取模型弹窗
│   ├── layout/                            # AixCanvasLogo、更新历史弹窗、PageShell 与 Toaster
│   └── ui/                                # 精简共享 UI 原语
├── lib/
│   ├── local-store/                       # IndexedDB 引擎、Blob 租约与 .canvas.zip 便携导入导出
│   ├── ai/                                # 动态 Registry、模型目录、SSRF 防护与执行器
│   └── canvas-space/                      # DAG 调度、自动布局、图栈、分组、模板与连线规则
└── tests/                                 # 核心算法、IndexedDB、素材库、AI 网关与回归单测
```

</details>

---

## 更新历史

本项目将根目录的 [CHANGELOG.md](./CHANGELOG.md) 作为唯一版本事实源，应用右上角 **「更新历史」** 弹窗会实时解析展示最新记录（当前版本 **`v0.5.1`**）。每次功能迭代、体验优化或 Bug 修复均同步记录于此。
