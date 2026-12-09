import {
  Image as ImageIcon,
  ImagePlus,
  Maximize2,
  ScanLine,
  SlidersHorizontal,
  StickyNote,
  Type,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { CanvasNodeTemplateId } from "@/lib/canvas-space/node-design-language";

export type CanvasNodeMenuType =
  | "text"
  | "imageAsset"
  | "image"
  | "imageEdit"
  | "imageTools"
  | "imageUpscale"
  | "backgroundRemoval"
  | "promptGenerator"
  | "imageToPrompt"
  | "stickyNote"
  | "videoGenerator";

export type CanvasNodeTone = "text" | "input" | "generate" | "edit" | "utility";

export type CanvasNodeMenuItem = {
  id: CanvasNodeMenuType;
  label: string;
  description: string;
  keywords: readonly string[];
  icon: LucideIcon;
  tone: CanvasNodeTone;
  implemented: boolean;
  templateId: CanvasNodeTemplateId;
};

export type CanvasNodeMenuGroup = {
  id: "input" | "generate" | "edit" | "utility";
  label: string;
  items: readonly CanvasNodeMenuItem[];
};

const INPUT_NODE_ITEMS: readonly CanvasNodeMenuItem[] = [
  {
    id: "text",
    icon: Type,
    label: "文本输入",
    description: "编写、翻译或传递提示词文本",
    keywords: ["text", "prompt", "文本", "文字", "提示词", "输入"],
    tone: "text",
    implemented: true,
    templateId: "text-input",
  },
  {
    id: "imageAsset",
    icon: ImageIcon,
    label: "图片素材",
    description: "上传、堆叠与切分参考图片",
    keywords: ["image", "asset", "upload", "图片", "图像", "素材", "上传", "参考图"],
    tone: "input",
    implemented: true,
    templateId: "media-asset",
  },
] as const;

const GENERATE_NODE_ITEMS: readonly CanvasNodeMenuItem[] = [
  {
    id: "image",
    icon: ImageIcon,
    label: "AI 文生图",
    description: "根据提示词批量生成高清图像",
    keywords: ["image", "generate", "text to image", "文生图", "生图", "出图", "生成"],
    tone: "generate",
    implemented: true,
    templateId: "media-generator",
  },
  {
    id: "promptGenerator",
    icon: Wand2,
    label: "提示词扩写",
    description: "将简短灵感扩写为结构化提示词",
    keywords: ["prompt", "generator", "expand", "提示词", "扩写", "优化", "润色"],
    tone: "generate",
    implemented: true,
    templateId: "text-generator",
  },
] as const;

const EDIT_NODE_ITEMS: readonly CanvasNodeMenuItem[] = [
  {
    id: "imageEdit",
    icon: ImagePlus,
    label: "AI 图像编辑",
    description: "结合多张参考图与指令改图重绘",
    keywords: ["image", "edit", "inpaint", "kontext", "改图", "编辑", "重绘", "局部修改"],
    tone: "edit",
    implemented: true,
    templateId: "media-edit",
  },
  {
    id: "imageTools",
    icon: SlidersHorizontal,
    label: "图像工具",
    description: "自由裁剪、旋转翻转与格式转换",
    keywords: ["image", "tools", "crop", "rotate", "resize", "裁剪", "旋转", "缩放", "工具"],
    tone: "edit",
    implemented: true,
    templateId: "media-tool",
  },
  {
    id: "imageUpscale",
    icon: Maximize2,
    label: "高清放大",
    description: "2K / 4K 超分辨率细节增强",
    keywords: ["upscale", "hd", "4k", "2k", "超分", "放大", "高清", "增强"],
    tone: "utility",
    implemented: true,
    templateId: "media-transform",
  },
  {
    id: "backgroundRemoval",
    icon: ScanLine,
    label: "智能抠图",
    description: "一键去除背景或纯色换底",
    keywords: ["background", "removal", "cutout", "alpha", "抠图", "去背景", "透明底", "换底"],
    tone: "utility",
    implemented: true,
    templateId: "media-transform",
  },
] as const;

const UTILITY_NODE_ITEMS: readonly CanvasNodeMenuItem[] = [
  {
    id: "imageToPrompt",
    icon: Wand2,
    label: "反推提示词",
    description: "从参考图像提取构图与风格描述",
    keywords: ["image to prompt", "reverse", "describe", "vision", "反推", "识图", "图生文"],
    tone: "utility",
    implemented: true,
    templateId: "reverse-media",
  },
  {
    id: "stickyNote",
    icon: StickyNote,
    label: "便签注释",
    description: "在画布自由记录工作流说明、分镜脚本与备注",
    keywords: ["sticky", "note", "memo", "comment", "便签", "注释", "笔记", "备注"],
    tone: "text",
    implemented: true,
    templateId: "text-input",
  },
  {
    id: "videoGenerator",
    icon: ImageIcon,
    label: "AI 视频生成",
    description: "预留给图生视频与动态镜头工作流",
    keywords: ["video", "motion", "视频"],
    tone: "generate",
    implemented: false,
    templateId: "media-generator",
  },
] as const;

export const CANVAS_NODE_MENU_GROUPS: readonly CanvasNodeMenuGroup[] = [
  { id: "input", label: "输入与素材", items: INPUT_NODE_ITEMS },
  { id: "generate", label: "AI 生成", items: GENERATE_NODE_ITEMS },
  { id: "edit", label: "编辑与增强", items: EDIT_NODE_ITEMS },
  { id: "utility", label: "视觉工具", items: UTILITY_NODE_ITEMS },
] as const;

export const CANVAS_NODE_MENU_ITEMS: readonly CanvasNodeMenuItem[] =
  CANVAS_NODE_MENU_GROUPS.flatMap((group) => group.items);

export const CANVAS_IMPLEMENTED_NODE_TYPES: readonly CanvasNodeMenuType[] =
  CANVAS_NODE_MENU_ITEMS.filter((item) => item.implemented).map(
    (item) => item.id
  );

export function isCanvasNodeMenuType(value: string): value is CanvasNodeMenuType {
  return CANVAS_IMPLEMENTED_NODE_TYPES.includes(value as CanvasNodeMenuType);
}

export function getCanvasNodeMenuItem(type: string): CanvasNodeMenuItem | null {
  return CANVAS_NODE_MENU_ITEMS.find((item) => item.id === type) ?? null;
}
