# Aix画布 项目协作与开发规范

## 更新历史维护铁律（必做）
- 项目根目录的 `CHANGELOG.md` 是页面右上角 **「更新历史」** 弹窗的唯一数据源（由 `/api/changelog` 实时读取解析）。
- **每次新增功能、体验优化或修复 Bug 时，必须在 `CHANGELOG.md` 顶部追加或补充对应版本的更新记录**，按以下标准格式书写：
  ```markdown
  ## [vX.Y.Z] · YYYY-MM-DD — 简短版本标题

  ### ✨ 新功能
  - **功能名称**：一句话说清改动内容与用户价值。

  ### ⚡ 体验优化
  - **优化点**：说明改进了什么体验。

  ### 🐛 Bug 修复
  - **问题简述**：说明修复了什么问题。
  ```
- 若新增了用户可见的新节点或核心画布能力，同时同步更新 `lib/changelog.ts` 中的 `AIX_CANVAS_FEATURES` 功能总览清单。

## 代码与验证规范
- 提交或交付前需通过 `npm run typecheck`、`npm run lint` 与 `npm test`。
- 保持 `components/canvas-space/CanvasArea.tsx` 模块化（< 1800 行），避免引入不可达死模块。
- 禁止改动 IndexedDB 数据库名（`ooxoo_canvas_studio_v1`）与本地存储键前缀，确保已有用户画板数据向后兼容。
