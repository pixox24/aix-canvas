export type ChangelogSectionKind = "feature" | "improvement" | "fix" | "other";

export type ChangelogItem = {
  kind: ChangelogSectionKind;
  sectionTitle: string;
  text: string;
};

export type ChangelogRelease = {
  version: string;
  date: string;
  title: string;
  items: ChangelogItem[];
};

export type CanvasFeatureGroup = {
  category: string;
  summary: string;
  capabilities: readonly string[];
};

export const AIX_CANVAS_FEATURES: readonly CanvasFeatureGroup[] = [
  {
    category: "10 类核心创作与注释节点",
    summary: "覆盖灵感输入、提示词工程、AI 图像生成编辑到后期精修与协作注释",
    capabilities: [
      "文本输入（TextNode）：提示词编写、中英双语流式互译",
      "提示词扩写（PromptGenerator）：简短灵感流式扩写为电影级提示词",
      "反推提示词（ImageToPrompt）：多模态识图流式提取构图、材质与光影描述",
      "图片素材（ImageAsset）：本地上传/拖拽/粘贴、多图图栈管理、2×2~6×6 网格一键切图与标注",
      "AI 文生图（Image）：批量多张生成、多画幅比例、Seed 锁定与质量档位控制",
      "AI 图像编辑（ImageEdit）：多图参考融合、局部改图重绘、Seed 复现",
      "图像工具（ImageTools）：纯前端裁剪、旋转翻转、缩放与格式转换",
      "高清放大（ImageUpscale）：2K / 4K / 自定义分辨率超分增强与前后滑动对比",
      "智能抠图（BackgroundRemoval）：透明底 / 纯色换底一键去背与前后对比",
      "便签注释（StickyNote）：4 色无端口自由注释块，记录分镜说明与工作流笔记",
    ],
  },
  {
    category: "无限画布编排与并发引擎",
    summary: "面向大画布与多分支工作流的高效拓扑调度与导航体系",
    capabilities: [
      "DAG 同层并发调度：无依赖分支同层并行运行（并发池控制），支持一键运行全图与实时任务队列中止",
      "智能端口连线校验：自动识别文本/图像端口兼容性、防环路检测、节点输出冻结（Freeze）",
      "大画布导航套件：可折叠 MiniMap 小地图、⌘K / Tab 全局命令面板（加节点/跳转已有节点/画布动作）",
      "布局与整理工具：一键自动整理拓扑排版（Auto-Layout）、多选六向对齐、水平/垂直等距分布、显式彩色分组",
      "完整快捷键体系：Space 抓手、V/H 工具切换、⌘Z/⌘⇧Z 撤销重做、⌘C/⌘V/⌘D 复制、⌘A 全选、⌘G 成组、⌘Enter 运行、F 聚焦、? 速查",
    ],
  },
  {
    category: "多模态 AI Provider 网关（BYOK + .env）",
    summary: "自带 API Key 开箱即用，支持自由扩展任意模型",
    capabilities: [
      "内置 6 大官方 Provider：OpenAI、Google Gemini、Anthropic Claude、Fal.ai、Replicate 与 OpenAI Compatible",
      "一键快捷预设与自动拉取：内置 OpenRouter / SiliconFlow / DeepSeek / Ollama 预设，支持从 /models 一键拉取勾选导入",
      "全量汉化属性面板：支持任意选中节点统一检视与微调参数、滑块控制与随机种子锁定",
      "安全防线：服务端密钥不回传前端、SSRF / DNS Rebinding 防护与代理 Fake-IP 中文排查提示",
    ],
  },
  {
    category: "Local-First 本地持久化与模板生态",
    summary: "零数据库零登录墙，全部高清素材与画板由本机掌控",
    capabilities: [
      "10 套高定预制工作流模板：覆盖生图创作、商业电商、视觉精修三大场景，支持分类筛选与一键载入",
      "浏览器 IndexedDB 持久化：Blob 引用计数共享存储、缩略图 LOD 分级加载、自动草稿保护",
      "便携无损迁移：导出 .canvas.zip（含全部内嵌原图）或轻量 .canvas.json，跨设备一键导入还原",
      "本地素材库：按上传/修图/AI 生成分类筛选、时间轴分组、高清灯箱预览与一键插入画布",
    ],
  },
] as const;

function classifySectionKind(heading: string): ChangelogSectionKind {
  const normalized = heading.toLowerCase();
  if (/新功能|feat|feature|新增/.test(normalized)) {
    return "feature";
  }
  if (/修复|fix|bug/.test(normalized)) {
    return "fix";
  }
  if (/优化|perf|improve|重构|体验/.test(normalized)) {
    return "improvement";
  }
  return "other";
}

/**
 * Parses project root `CHANGELOG.md` into structured release records.
 */
export function parseChangelogMarkdown(markdown: string): ChangelogRelease[] {
  const lines = markdown.split(/\r?\n/);
  const releases: ChangelogRelease[] = [];

  let currentRelease: ChangelogRelease | null = null;
  let currentSectionTitle = "更新内容";
  let currentSectionKind: ChangelogSectionKind = "other";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Release heading: `## [v0.5.0] · 2026-12-09 — Title` or `## [v0.5.0] - 2026-12-09`
    const releaseMatch = line.match(
      /^##\s+\[?([^\]·—\-\s]+)\]?\s*(?:[·\-–—]\s*(\d{4}-\d{2}-\d{2}))?\s*(?:[—–\-:]\s*(.+))?$/
    );
    if (releaseMatch) {
      currentRelease = {
        version: releaseMatch[1]?.trim() || "Unreleased",
        date: releaseMatch[2]?.trim() || "",
        title: releaseMatch[3]?.trim() || "",
        items: [],
      };
      releases.push(currentRelease);
      currentSectionTitle = "更新内容";
      currentSectionKind = "other";
      continue;
    }

    // Section subheading: `### ✨ 新功能`
    const sectionMatch = line.match(/^###\s+(.+)$/);
    if (sectionMatch && currentRelease) {
      currentSectionTitle = sectionMatch[1]!.trim();
      currentSectionKind = classifySectionKind(currentSectionTitle);
      continue;
    }

    // Bullet item: `- ...` or `* ...`
    const bulletMatch = line.match(/^[-*]\s+(.+)$/);
    if (bulletMatch && currentRelease) {
      currentRelease.items.push({
        kind: currentSectionKind,
        sectionTitle: currentSectionTitle,
        text: bulletMatch[1]!.trim(),
      });
    }
  }

  return releases;
}
