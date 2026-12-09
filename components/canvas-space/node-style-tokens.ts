export const CANVAS_NODE_RADIUS_CLASSES = {
  outer: "rounded-2xl",
  /** 外层圆角(16px)减去 border-2(2px) 后的内层圆角，消除极端比例下的亚像素缝隙 */
  outerInset: "rounded-[14px]",
  inner: "rounded-lg",
  top: "rounded-t-2xl",
  bottom: "rounded-b-2xl",
} as const;
