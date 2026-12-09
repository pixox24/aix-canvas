import type { Edge, Node } from "@xyflow/react";
import type { CanvasGroup } from "@/lib/canvas-space/groups";

export type CanvasStarterTemplateId =
  | "prompt-to-image"
  | "grid-concept-upscale"
  | "ecommerce-product-scene"
  | "reverse-style-variation"
  | "dual-image-fusion"
  | "edit-and-cutout"
  | "social-cover-dual-ratio"
  | "old-photo-restore-4k"
  | "ip-character-turnaround"
  | "style-transfer-recreate";

export type CanvasStarterTemplateCategory = "generate" | "commerce" | "refine";

export type CanvasStarterTemplateMeta = {
  id: CanvasStarterTemplateId;
  title: string;
  subtitle: string;
  badge: string;
  category: CanvasStarterTemplateCategory;
  categoryLabel: string;
  thumbnailSrc: string;
  nodeCount: number;
  featured: boolean;
  flowSteps: readonly string[];
};

export const CANVAS_STARTER_TEMPLATE_CATEGORIES: readonly {
  id: "all" | CanvasStarterTemplateCategory;
  label: string;
}[] = [
  { id: "all", label: "全部模板" },
  { id: "generate", label: "生图创作" },
  { id: "commerce", label: "商业电商" },
  { id: "refine", label: "视觉精修" },
] as const;

export const CANVAS_STARTER_TEMPLATES: readonly CanvasStarterTemplateMeta[] = [
  {
    id: "prompt-to-image",
    title: "灵感扩写 · 电影感文生图",
    subtitle: "输入一句简单创意，自动扩写电影级分镜提示词并批量出图",
    badge: "创意生图",
    category: "generate",
    categoryLabel: "生图创作",
    thumbnailSrc: "/templates/prompt-to-image.jpg",
    nodeCount: 3,
    featured: true,
    flowSteps: ["文本灵感", "提示词扩写", "AI 生图"],
  },
  {
    id: "grid-concept-upscale",
    title: "四宫格概念板 · 4K 超分",
    subtitle: "生成 2×2 多视角设计概念板，支持一键切分精选并直出 4K 高清",
    badge: "分镜超分",
    category: "generate",
    categoryLabel: "生图创作",
    thumbnailSrc: "/templates/grid-concept-upscale.jpg",
    nodeCount: 3,
    featured: true,
    flowSteps: ["概念词", "四宫格生图", "4K 超分"],
  },
  {
    id: "ecommerce-product-scene",
    title: "电商商品抠图 · 场景融合",
    subtitle: "商品原图一键去底，融入高定静物场景并输出 4K 商业主图",
    badge: "商业主图",
    category: "commerce",
    categoryLabel: "商业电商",
    thumbnailSrc: "/templates/ecommerce-product-scene.jpg",
    nodeCount: 4,
    featured: true,
    flowSteps: ["商品图", "抠图", "场景改图", "4K超分"],
  },
  {
    id: "reverse-style-variation",
    title: "参考图反推 · 同风格裂变",
    subtitle: "上传样图自动提取光影与镜头提示词，二次扩写批量衍生同系新作",
    badge: "同风裂变",
    category: "generate",
    categoryLabel: "生图创作",
    thumbnailSrc: "/templates/reverse-style-variation.jpg",
    nodeCount: 4,
    featured: true,
    flowSteps: ["参考图", "反推词", "扩写", "裂变生图"],
  },
  {
    id: "dual-image-fusion",
    title: "双图创意融合 · 多参考合成",
    subtitle: "同时接入主体图与材质/场景参考图，按指令无缝合成高质感视觉",
    badge: "多图融合",
    category: "commerce",
    categoryLabel: "商业电商",
    thumbnailSrc: "/templates/dual-image-fusion.jpg",
    nodeCount: 4,
    featured: true,
    flowSteps: ["双图素材", "融合指令", "AI 改图"],
  },
  {
    id: "edit-and-cutout",
    title: "人像精修 · 换景与透明抠图",
    subtitle: "上传人像原图，同步反推造型描述、局部换景精修并输出透明底",
    badge: "人像精修",
    category: "refine",
    categoryLabel: "视觉精修",
    thumbnailSrc: "/templates/edit-and-cutout.jpg",
    nodeCount: 4,
    featured: true,
    flowSteps: ["人像原图", "反推/改图", "智能抠图"],
  },
  {
    id: "social-cover-dual-ratio",
    title: "双画幅封面海报 · 同步出图",
    subtitle: "一次扩写视觉主题，并行生成 3:4 竖版封面与 16:9 横版头图",
    badge: "双画幅",
    category: "commerce",
    categoryLabel: "商业电商",
    thumbnailSrc: "/templates/social-cover-dual-ratio.jpg",
    nodeCount: 4,
    featured: false,
    flowSteps: ["主题文案", "提示词扩写", "3:4 + 16:9"],
  },
  {
    id: "old-photo-restore-4k",
    title: "老照片 / 低清图 · 精修放大",
    subtitle: "先经图像工具裁剪校色，再由 AI 细节修复与 4K 超分重现通透质感",
    badge: "画质修复",
    category: "refine",
    categoryLabel: "视觉精修",
    thumbnailSrc: "/templates/old-photo-restore-4k.jpg",
    nodeCount: 4,
    featured: false,
    flowSteps: ["原图", "精裁", "AI修复", "4K超分"],
  },
  {
    id: "ip-character-turnaround",
    title: "IP 角色三视图 · 透明立绘",
    subtitle: "从角色设定直出正/侧/背三视图，自动抠图去底并 4K 超分交付",
    badge: "角色设定",
    category: "generate",
    categoryLabel: "生图创作",
    thumbnailSrc: "/templates/ip-character-turnaround.jpg",
    nodeCount: 4,
    featured: false,
    flowSteps: ["设定", "三视图", "抠图", "4K超分"],
  },
  {
    id: "style-transfer-recreate",
    title: "风格迁移 · 二次创作闭环",
    subtitle: "提取风格样图笔触与色调，保留原图构图重绘并经图像工具精裁",
    badge: "风格迁移",
    category: "refine",
    categoryLabel: "视觉精修",
    thumbnailSrc: "/templates/style-transfer-recreate.jpg",
    nodeCount: 5,
    featured: false,
    flowSteps: ["双原图", "反推风", "AI重绘", "精裁"],
  },
] as const;

export function isCanvasStarterTemplateId(
  value: string | null | undefined
): value is CanvasStarterTemplateId {
  return CANVAS_STARTER_TEMPLATES.some((item) => item.id === value);
}

export function buildCanvasStarterTemplateGraph(
  templateId: CanvasStarterTemplateId,
  now = new Date()
): {
  name: string;
  nodes: Node[];
  edges: Edge[];
  groups: CanvasGroup[];
} {
  const stamp = now.getTime();
  const createdAt = now.toISOString();

  if (templateId === "prompt-to-image") {
    const textId = `text-${stamp}-1`;
    const promptGenId = `promptGenerator-${stamp}-2`;
    const imageGenId = `image-${stamp}-3`;

    return {
      name: "灵感扩写生图工作流",
      nodes: [
        {
          id: textId,
          type: "text",
          position: { x: 80, y: 180 },
          data: {
            label: "创意种子",
            text: "雨夜东京街角的独立黑胶唱片店，温暖琥珀色灯光透过落地窗映在湿润石板路上，胶片颗粒质感",
            prompt:
              "雨夜东京街角的独立黑胶唱片店，温暖琥珀色灯光透过落地窗映在湿润石板路上，胶片颗粒质感",
          },
        },
        {
          id: promptGenId,
          type: "promptGenerator",
          position: { x: 560, y: 120 },
          data: {
            label: "电影感提示词扩写",
            prompt: "",
          },
        },
        {
          id: imageGenId,
          type: "image",
          position: { x: 1180, y: 80 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "AI 文生图",
            prompt: "",
            ratio: "16:9",
            aspectRatio: "16:9",
            generationCount: 2,
          },
        },
      ],
      edges: [
        {
          id: `e-${textId}-${promptGenId}`,
          source: textId,
          target: promptGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${promptGenId}-${imageGenId}`,
          source: promptGenId,
          target: imageGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "灵感扩写 → 批量生图",
          color: "indigo",
          bounds: { x: 40, y: 40, width: 1780, height: 680 },
          createdAt,
          nodeIds: [textId, promptGenId, imageGenId],
        },
      ],
    };
  }

  if (templateId === "grid-concept-upscale") {
    const textId = `text-${stamp}-1`;
    const imageGenId = `image-${stamp}-2`;
    const upscaleId = `imageUpscale-${stamp}-3`;

    return {
      name: "四宫格概念与超分工作流",
      nodes: [
        {
          id: textId,
          type: "text",
          position: { x: 80, y: 200 },
          data: {
            label: "四宫格设定词",
            text: "极简主义铝镁合金头戴式耳机工业设计，2x2 四宫格展示板（正视图、侧视图、耳罩材质微距、佩戴场景），纯净影棚柔光",
            prompt:
              "极简主义铝镁合金头戴式耳机工业设计，2x2 四宫格展示板（正视图、侧视图、耳罩材质微距、佩戴场景），纯净影棚柔光",
          },
        },
        {
          id: imageGenId,
          type: "image",
          position: { x: 580, y: 80 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "2×2 概念板生成（产出后可切分）",
            prompt: "",
            ratio: "1:1",
            aspectRatio: "1:1",
            generationCount: 1,
          },
        },
        {
          id: upscaleId,
          type: "imageUpscale",
          position: { x: 1320, y: 140 },
          data: {
            label: "4K 高清放大",
            resolutionPreset: "4K",
            resolutionMode: "preset",
          },
        },
      ],
      edges: [
        {
          id: `e-${textId}-${imageGenId}`,
          source: textId,
          target: imageGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${imageGenId}-${upscaleId}`,
          source: imageGenId,
          target: upscaleId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "多视角探索 → 4K 超分",
          color: "emerald",
          bounds: { x: 40, y: 40, width: 1820, height: 680 },
          createdAt,
          nodeIds: [textId, imageGenId, upscaleId],
        },
      ],
    };
  }

  if (templateId === "ecommerce-product-scene") {
    const productId = `imageAsset-${stamp}-1`;
    const cutoutId = `backgroundRemoval-${stamp}-2`;
    const sceneEditId = `imageEdit-${stamp}-3`;
    const upscaleId = `imageUpscale-${stamp}-4`;

    return {
      name: "电商商品抠图与场景融合",
      nodes: [
        {
          id: productId,
          type: "imageAsset",
          position: { x: 80, y: 200 },
          data: {
            type: "imageAsset",
            label: "上传商品原图",
          },
        },
        {
          id: cutoutId,
          type: "backgroundRemoval",
          position: { x: 580, y: 200 },
          data: {
            label: "一键白底 / 透明抠图",
          },
        },
        {
          id: sceneEditId,
          type: "imageEdit",
          position: { x: 1120, y: 120 },
          data: {
            label: "高定商业场景融合",
            prompt:
              "严格保留商品外形、材质与标签文字不变，将商品自然摆放在湿润深色火山玄武岩台面上，柔和晨雾背景，棚拍轮廓光与真实倒影",
            ratio: "3:4",
            aspectRatio: "3:4",
          },
        },
        {
          id: upscaleId,
          type: "imageUpscale",
          position: { x: 1820, y: 180 },
          data: {
            label: "4K 商业主图超分",
            resolutionPreset: "4K",
            resolutionMode: "preset",
          },
        },
      ],
      edges: [
        {
          id: `e-${productId}-${cutoutId}`,
          source: productId,
          target: cutoutId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${cutoutId}-${sceneEditId}`,
          source: cutoutId,
          target: sceneEditId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${sceneEditId}-${upscaleId}`,
          source: sceneEditId,
          target: upscaleId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "商品去底 → 场景融合 → 4K 交付",
          color: "amber",
          bounds: { x: 40, y: 60, width: 2320, height: 700 },
          createdAt,
          nodeIds: [productId, cutoutId, sceneEditId, upscaleId],
        },
      ],
    };
  }

  if (templateId === "reverse-style-variation") {
    const refAssetId = `imageAsset-${stamp}-1`;
    const reverseId = `imageToPrompt-${stamp}-2`;
    const promptGenId = `promptGenerator-${stamp}-3`;
    const imageGenId = `image-${stamp}-4`;

    return {
      name: "参考图反推与同风格裂变",
      nodes: [
        {
          id: refAssetId,
          type: "imageAsset",
          position: { x: 80, y: 180 },
          data: {
            type: "imageAsset",
            label: "上传风格参考样图",
          },
        },
        {
          id: reverseId,
          type: "imageToPrompt",
          position: { x: 580, y: 140 },
          data: {
            label: "提取构图与光影提示词",
            prompt:
              "提取画面的艺术风格、色彩倾向、镜头焦段与布光逻辑，生成精炼英文描述",
          },
        },
        {
          id: promptGenId,
          type: "promptGenerator",
          position: { x: 1120, y: 140 },
          data: {
            label: "同风格变体扩写",
            prompt: "",
          },
        },
        {
          id: imageGenId,
          type: "image",
          position: { x: 1720, y: 80 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "同风格裂变出图",
            prompt: "",
            ratio: "3:4",
            aspectRatio: "3:4",
            generationCount: 2,
          },
        },
      ],
      edges: [
        {
          id: `e-${refAssetId}-${reverseId}`,
          source: refAssetId,
          target: reverseId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${reverseId}-${promptGenId}`,
          source: reverseId,
          target: promptGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${promptGenId}-${imageGenId}`,
          source: promptGenId,
          target: imageGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "样图反推 → 风格扩写 → 批量裂变",
          color: "violet",
          bounds: { x: 40, y: 40, width: 2320, height: 700 },
          createdAt,
          nodeIds: [refAssetId, reverseId, promptGenId, imageGenId],
        },
      ],
    };
  }

  if (templateId === "dual-image-fusion") {
    const subjectAssetId = `imageAsset-${stamp}-1`;
    const sceneAssetId = `imageAsset-${stamp}-2`;
    const instructionId = `text-${stamp}-3`;
    const fusionEditId = `imageEdit-${stamp}-4`;

    return {
      name: "双图创意融合合成工作流",
      nodes: [
        {
          id: subjectAssetId,
          type: "imageAsset",
          position: { x: 80, y: 40 },
          data: {
            type: "imageAsset",
            label: "参考图 1 · 核心主体",
          },
        },
        {
          id: sceneAssetId,
          type: "imageAsset",
          position: { x: 80, y: 500 },
          data: {
            type: "imageAsset",
            label: "参考图 2 · 场景 / 材质",
          },
        },
        {
          id: instructionId,
          type: "text",
          position: { x: 80, y: 960 },
          data: {
            label: "融合合成指令",
            text: "将图 1 的主体结构与图 2 的材质光影和空间环境自然融合，统一透视、环境反射与阴影层次，电影级影棚精修质感",
            prompt:
              "将图 1 的主体结构与图 2 的材质光影和空间环境自然融合，统一透视、环境反射与阴影层次，电影级影棚精修质感",
          },
        },
        {
          id: fusionEditId,
          type: "imageEdit",
          position: { x: 760, y: 360 },
          data: {
            label: "多图融合 AI 编辑",
            prompt: "",
            ratio: "16:9",
            aspectRatio: "16:9",
          },
        },
      ],
      edges: [
        {
          id: `e-${subjectAssetId}-${fusionEditId}`,
          source: subjectAssetId,
          target: fusionEditId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${sceneAssetId}-${fusionEditId}`,
          source: sceneAssetId,
          target: fusionEditId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${instructionId}-${fusionEditId}`,
          source: instructionId,
          target: fusionEditId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "双图素材 + 指令 → AI 融合合成",
          color: "indigo",
          bounds: { x: 40, y: 0, width: 1380, height: 1260 },
          createdAt,
          nodeIds: [subjectAssetId, sceneAssetId, instructionId, fusionEditId],
        },
      ],
    };
  }

  if (templateId === "social-cover-dual-ratio") {
    const briefId = `text-${stamp}-1`;
    const promptGenId = `promptGenerator-${stamp}-2`;
    const verticalId = `image-${stamp}-3`;
    const wideId = `image-${stamp}-4`;

    return {
      name: "双画幅封面海报同步工作流",
      nodes: [
        {
          id: briefId,
          type: "text",
          position: { x: 80, y: 380 },
          data: {
            label: "封面视觉主题",
            text: "极简建筑几何感静物，暖调洞石拱门与拉丝青铜球体，午后斜射阳光在深炭灰墙面投下利落光影，留白构图适合杂志封面",
            prompt:
              "极简建筑几何感静物，暖调洞石拱门与拉丝青铜球体，午后斜射阳光在深炭灰墙面投下利落光影，留白构图适合杂志封面",
          },
        },
        {
          id: promptGenId,
          type: "promptGenerator",
          position: { x: 560, y: 340 },
          data: {
            label: "海报级视觉提示词扩写",
            prompt: "",
          },
        },
        {
          id: verticalId,
          type: "image",
          position: { x: 1180, y: 40 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "3:4 竖版小红书封面",
            prompt: "",
            ratio: "3:4",
            aspectRatio: "3:4",
            generationCount: 1,
          },
        },
        {
          id: wideId,
          type: "image",
          position: { x: 1180, y: 720 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "16:9 横版头图 / 视频封面",
            prompt: "",
            ratio: "16:9",
            aspectRatio: "16:9",
            generationCount: 1,
          },
        },
      ],
      edges: [
        {
          id: `e-${briefId}-${promptGenId}`,
          source: briefId,
          target: promptGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${promptGenId}-${verticalId}`,
          source: promptGenId,
          target: verticalId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${promptGenId}-${wideId}`,
          source: promptGenId,
          target: wideId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "主题扩写 → 3:4 & 16:9 双画幅同步出图",
          color: "amber",
          bounds: { x: 40, y: 0, width: 1780, height: 1380 },
          createdAt,
          nodeIds: [briefId, promptGenId, verticalId, wideId],
        },
      ],
    };
  }

  if (templateId === "old-photo-restore-4k") {
    const assetId = `imageAsset-${stamp}-1`;
    const toolsId = `imageTools-${stamp}-2`;
    const restoreEditId = `imageEdit-${stamp}-3`;
    const upscaleId = `imageUpscale-${stamp}-4`;

    return {
      name: "老照片与低清图精修放大",
      nodes: [
        {
          id: assetId,
          type: "imageAsset",
          position: { x: 80, y: 200 },
          data: {
            type: "imageAsset",
            label: "上传旧图 / 低清图",
          },
        },
        {
          id: toolsId,
          type: "imageTools",
          position: { x: 580, y: 160 },
          data: {
            label: "裁剪校形与基础预处理",
          },
        },
        {
          id: restoreEditId,
          type: "imageEdit",
          position: { x: 1180, y: 120 },
          data: {
            label: "AI 细节修复与去噪",
            prompt:
              "高保真修复照片划痕、压缩噪点与运动模糊，完整保留人物神态与原始构图，还原自然皮肤纹理与镜头清晰度",
            ratio: "1:1",
            aspectRatio: "1:1",
          },
        },
        {
          id: upscaleId,
          type: "imageUpscale",
          position: { x: 1880, y: 180 },
          data: {
            label: "4K 超分辨率放大",
            resolutionPreset: "4K",
            resolutionMode: "preset",
          },
        },
      ],
      edges: [
        {
          id: `e-${assetId}-${toolsId}`,
          source: assetId,
          target: toolsId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${toolsId}-${restoreEditId}`,
          source: toolsId,
          target: restoreEditId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${restoreEditId}-${upscaleId}`,
          source: restoreEditId,
          target: upscaleId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "预处理 → AI 修复 → 4K 超分还原",
          color: "rose",
          bounds: { x: 40, y: 60, width: 2380, height: 700 },
          createdAt,
          nodeIds: [assetId, toolsId, restoreEditId, upscaleId],
        },
      ],
    };
  }

  if (templateId === "ip-character-turnaround") {
    const promptId = `text-${stamp}-1`;
    const imageGenId = `image-${stamp}-2`;
    const cutoutId = `backgroundRemoval-${stamp}-3`;
    const upscaleId = `imageUpscale-${stamp}-4`;

    return {
      name: "IP 角色三视图与透明立绘",
      nodes: [
        {
          id: promptId,
          type: "text",
          position: { x: 80, y: 200 },
          data: {
            label: "IP 角色设定词",
            text: "潮玩盲盒风格未来探险家白狐角色三视图（正面、侧面、背面同排站立），哑光陶瓷白机身配钛金属护目镜，纯色影棚背景，C4D Octane 细腻材质渲染",
            prompt:
              "潮玩盲盒风格未来探险家白狐角色三视图（正面、侧面、背面同排站立），哑光陶瓷白机身配钛金属护目镜，纯色影棚背景，C4D Octane 细腻材质渲染",
          },
        },
        {
          id: imageGenId,
          type: "image",
          position: { x: 580, y: 80 },
          data: {
            type: "image",
            sourceMode: "generate",
            label: "三视图立绘生成",
            prompt: "",
            ratio: "16:9",
            aspectRatio: "16:9",
            generationCount: 1,
          },
        },
        {
          id: cutoutId,
          type: "backgroundRemoval",
          position: { x: 1300, y: 160 },
          data: {
            label: "角色透明底抠图",
          },
        },
        {
          id: upscaleId,
          type: "imageUpscale",
          position: { x: 1840, y: 160 },
          data: {
            label: "4K 资产超分交付",
            resolutionPreset: "4K",
            resolutionMode: "preset",
          },
        },
      ],
      edges: [
        {
          id: `e-${promptId}-${imageGenId}`,
          source: promptId,
          target: imageGenId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${imageGenId}-${cutoutId}`,
          source: imageGenId,
          target: cutoutId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${cutoutId}-${upscaleId}`,
          source: cutoutId,
          target: upscaleId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "角色设定 → 三视图 → 透明底 4K 立绘",
          color: "emerald",
          bounds: { x: 40, y: 40, width: 2340, height: 700 },
          createdAt,
          nodeIds: [promptId, imageGenId, cutoutId, upscaleId],
        },
      ],
    };
  }

  if (templateId === "style-transfer-recreate") {
    const sourceAssetId = `imageAsset-${stamp}-1`;
    const styleAssetId = `imageAsset-${stamp}-2`;
    const styleReverseId = `imageToPrompt-${stamp}-3`;
    const restyleEditId = `imageEdit-${stamp}-4`;
    const toolsId = `imageTools-${stamp}-5`;

    return {
      name: "风格迁移与二次创作闭环",
      nodes: [
        {
          id: styleAssetId,
          type: "imageAsset",
          position: { x: 80, y: 40 },
          data: {
            type: "imageAsset",
            label: "上传风格参考图",
          },
        },
        {
          id: styleReverseId,
          type: "imageToPrompt",
          position: { x: 600, y: 40 },
          data: {
            label: "反推笔触与色彩风格词",
            prompt:
              "忽略画面具体主体，仅精准提取该图像的绘画媒介、笔触肌理、色彩搭配与艺术风格提示词",
          },
        },
        {
          id: sourceAssetId,
          type: "imageAsset",
          position: { x: 80, y: 520 },
          data: {
            type: "imageAsset",
            label: "上传待重绘原图",
          },
        },
        {
          id: restyleEditId,
          type: "imageEdit",
          position: { x: 1180, y: 260 },
          data: {
            label: "风格迁移 AI 重绘",
            prompt: "",
            ratio: "16:9",
            aspectRatio: "16:9",
          },
        },
        {
          id: toolsId,
          type: "imageTools",
          position: { x: 1880, y: 300 },
          data: {
            label: "二次构图精裁与格式导出",
          },
        },
      ],
      edges: [
        {
          id: `e-${styleAssetId}-${styleReverseId}`,
          source: styleAssetId,
          target: styleReverseId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${styleReverseId}-${restyleEditId}`,
          source: styleReverseId,
          target: restyleEditId,
          sourceHandle: "out",
          targetHandle: "text-in",
          type: "custom",
        },
        {
          id: `e-${sourceAssetId}-${restyleEditId}`,
          source: sourceAssetId,
          target: restyleEditId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
        {
          id: `e-${restyleEditId}-${toolsId}`,
          source: restyleEditId,
          target: toolsId,
          sourceHandle: "img-out",
          targetHandle: "img-in",
          type: "custom",
        },
      ],
      groups: [
        {
          id: `canvas-group-${stamp}-1`,
          name: "风格提取 + 原图构图 → AI 重绘精裁",
          color: "violet",
          bounds: { x: 40, y: 0, width: 2420, height: 1020 },
          createdAt,
          nodeIds: [
            styleAssetId,
            styleReverseId,
            sourceAssetId,
            restyleEditId,
            toolsId,
          ],
        },
      ],
    };
  }

  // Default / "edit-and-cutout"
  const assetId = `imageAsset-${stamp}-1`;
  const reverseId = `imageToPrompt-${stamp}-2`;
  const editId = `imageEdit-${stamp}-3`;
  const cutoutId = `backgroundRemoval-${stamp}-4`;

  return {
    name: "人像精修与换景抠图工作流",
    nodes: [
      {
        id: assetId,
        type: "imageAsset",
        position: { x: 80, y: 240 },
        data: {
          type: "imageAsset",
          label: "上传人像 / 参考原图",
        },
      },
      {
        id: reverseId,
        type: "imageToPrompt",
        position: { x: 620, y: 40 },
        data: {
          label: "反推构图提示词",
          prompt: "提取主体材质、光影方向与镜头语言，输出精炼英文提示词",
        },
      },
      {
        id: editId,
        type: "imageEdit",
        position: { x: 620, y: 580 },
        data: {
          label: "AI 局部改图换景",
          prompt:
            "保持人物五官、服装造型与光影自然一致，将背景替换为柔和银灰影棚光效或晨雾氛围场景",
          ratio: "3:4",
          aspectRatio: "3:4",
        },
      },
      {
        id: cutoutId,
        type: "backgroundRemoval",
        position: { x: 1360, y: 640 },
        data: {
          label: "透明背景智能抠图",
        },
      },
    ],
    edges: [
      {
        id: `e-${assetId}-${reverseId}`,
        source: assetId,
        target: reverseId,
        sourceHandle: "img-out",
        targetHandle: "img-in",
        type: "custom",
      },
      {
        id: `e-${assetId}-${editId}`,
        source: assetId,
        target: editId,
        sourceHandle: "img-out",
        targetHandle: "img-in",
        type: "custom",
      },
      {
        id: `e-${editId}-${cutoutId}`,
        source: editId,
        target: cutoutId,
        sourceHandle: "img-out",
        targetHandle: "img-in",
        type: "custom",
      },
    ],
    groups: [
      {
        id: `canvas-group-${stamp}-1`,
        name: "人像反推 + 换景精修与透明抠图闭环",
        color: "cyan",
        bounds: { x: 40, y: 0, width: 1860, height: 1220 },
        createdAt,
        nodeIds: [assetId, reverseId, editId, cutoutId],
      },
    ],
  };
}
