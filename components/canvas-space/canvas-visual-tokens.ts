export const CANVAS_CONTROL_SIZE_CLASSES = {
  toolbarButton: "h-10 w-10",
  viewportButton: "h-10 w-10",
  nodeActionButton: "h-8 w-8",
  field: "h-8",
} as const;

export const CANVAS_SURFACE_CLASSES = {
  panel:
    "border border-[var(--canvas-panel-border)] bg-[var(--canvas-panel-bg)] backdrop-blur-md",
  node:
    "border border-[var(--canvas-node-border)] bg-[var(--canvas-node-bg)] text-[var(--canvas-text-primary)]",
  field:
    "border border-[var(--canvas-field-border)] bg-[var(--canvas-field-bg)] text-[var(--canvas-text-secondary)]",
  menu:
    "border border-[var(--canvas-panel-border)] bg-[var(--canvas-menu-bg)] backdrop-blur-md",
} as const;

export const CANVAS_NODE_PILL_CLASSES = {
  group: "pointer-events-auto flex min-w-0 items-center gap-2",
  surface:
    "nodrag nopan flex h-9 min-w-0 items-center rounded-full border-0 bg-[#242424] text-[15px] font-semibold text-[#8a8a92] transition-colors",
  interactive:
    "cursor-pointer hover:bg-[#2e2e2e] hover:text-[#d4d4d8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--canvas-accent)]/70 disabled:cursor-not-allowed disabled:opacity-40",
  inactive: "bg-[#242424] text-[#8a8a92] hover:bg-[#2e2e2e] hover:text-[#d4d4d8]",
  active:
    "bg-[#343434] text-[#f4f4f5] hover:bg-[#343434] hover:text-[#f4f4f5]",
  dropdownItem:
    "mx-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors",
  dropdownItemInactive:
    "text-[#8a8a92] hover:bg-[#2a2a2a] hover:text-[#d4d4d8]",
  dropdownItemActive:
    "bg-[#343434] text-[#f4f4f5] hover:bg-[#343434] hover:text-[#f4f4f5]",
  select:
    "h-9 rounded-full border-0 bg-[#242424] px-4 text-[15px] font-semibold text-zinc-300 hover:bg-[#2e2e2e]",
  input:
    "nodrag nopan nowheel h-9 min-w-0 rounded-full border-0 bg-[#242424] px-4 text-[15px] font-semibold text-zinc-300 outline-none transition-colors placeholder:text-zinc-500 hover:bg-[#2e2e2e] focus-visible:bg-[#2e2e2e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--canvas-accent)]/70 disabled:cursor-not-allowed disabled:opacity-40",
  iconButton:
    "nodrag nopan flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-0 bg-[#242424] text-zinc-400 transition-colors hover:bg-[#2e2e2e] hover:text-zinc-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--canvas-accent)]/70 disabled:cursor-not-allowed disabled:opacity-40",
  runButton: "shrink-0",
  stepperButton:
    "h-full w-9 transition-colors hover:bg-[#2e2e2e] hover:text-zinc-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40",
  stepperValue: "min-w-0 flex-1 text-center",
  copyButton:
    "border-0 bg-[#242424] text-zinc-400 backdrop-blur-0 hover:bg-[#2e2e2e] hover:text-zinc-100",
} as const;

export const CANVAS_NODE_TONE_CLASSES = {
  text: {
    iconBg: "bg-[var(--canvas-node-tone-text-bg)]",
    iconText: "text-[var(--canvas-node-tone-text)]",
    marker: "bg-[var(--canvas-node-tone-text)]",
  },
  input: {
    iconBg: "bg-[var(--canvas-node-tone-input-bg)]",
    iconText: "text-[var(--canvas-node-tone-input)]",
    marker: "bg-[var(--canvas-node-tone-input)]",
  },
  generate: {
    iconBg: "bg-[var(--canvas-node-tone-generate-bg)]",
    iconText: "text-[var(--canvas-node-tone-generate)]",
    marker: "bg-[var(--canvas-node-tone-generate)]",
  },
  edit: {
    iconBg: "bg-[var(--canvas-node-tone-edit-bg)]",
    iconText: "text-[var(--canvas-node-tone-edit)]",
    marker: "bg-[var(--canvas-node-tone-edit)]",
  },
  utility: {
    iconBg: "bg-[var(--canvas-node-tone-utility-bg)]",
    iconText: "text-[var(--canvas-node-tone-utility)]",
    marker: "bg-[var(--canvas-node-tone-utility)]",
  },
} as const;

export const CANVAS_STATUS_TONE_CLASSES = {
  info: "border-[var(--canvas-status-info-border)] bg-[var(--canvas-status-info-bg)] text-[var(--canvas-status-info)]",
  success:
    "border-[var(--canvas-status-success-border)] bg-[var(--canvas-status-success-bg)] text-[var(--canvas-status-success)]",
  warning:
    "border-[var(--canvas-status-warning-border)] bg-[var(--canvas-status-warning-bg)] text-[var(--canvas-status-warning)]",
  error:
    "border-[var(--canvas-status-error-border)] bg-[var(--canvas-status-error-bg)] text-[var(--canvas-status-error)]",
  frozen:
    "border-[var(--canvas-status-frozen-border)] bg-[var(--canvas-status-frozen-bg)] text-[var(--canvas-status-frozen)]",
} as const;
