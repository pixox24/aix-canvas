export const CANVAS_ACTION_SHORTCUTS = {
  annotate: {
    label: "涂鸦批注",
    key: "A",
    matcher: "a",
  },
  copy: {
    label: "复制文本",
    key: "Shift+C",
    matcher: "shift+c",
  },
  duplicate: {
    label: "复制节点",
    key: "⌘D / Ctrl+D",
    matcher: "copy-paste",
  },
  delete: {
    label: "删除节点",
    key: "Backspace / Del",
    matcher: "delete",
  },
  download: {
    label: "下载原图",
    key: "Shift+D",
    matcher: "shift+d",
  },
  runCurrent: {
    label: "仅运行当前节点",
    description:
      "直接使用上游已有结果或当前节点输入运行，不重新执行上游节点。",
    key: "⌘↵ / Ctrl+Enter",
    matcher: "primary+enter",
  },
  runToHere: {
    label: "运行至此处",
    description:
      "按依赖顺序运行上游未冻结节点并最终执行当前节点；已冻结节点直接复用结果。",
    key: "",
    matcher: "none",
  },
  freeze: {
    label: "锁定/冻结结果",
    description:
      "在下游链路运行中直接复用当前输出，避免重复调用模型。",
    key: "F",
    matcher: "f",
  },
  run: {
    label: "运行当前节点",
    key: "⌘↵ / Ctrl+Enter",
    matcher: "primary+enter",
  },
  translate: {
    label: "翻译为英文提示词",
    key: "⌘⇧↵ / Ctrl+Shift+Enter",
    matcher: "primary+shift+enter",
  },
  upload: {
    label: "上传图片",
    key: "U",
    matcher: "u",
  },
  view: {
    label: "全屏预览",
    key: "Enter",
    matcher: "enter",
  },
} as const;
