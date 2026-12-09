import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Flat semantic tokens are the new source of truth.
        base: "var(--color-bg-base)",
        panel: "var(--color-bg-panel)",
        elevated: "var(--color-bg-elevated)",
        surface: "var(--color-bg-surface)",
        overlay: "var(--color-bg-overlay)",
        primary: "var(--color-text-primary)",
        secondary: "var(--color-text-secondary)",
        "emphasis-soft": "var(--color-text-emphasis-soft)",
        emphasis: "var(--color-text-emphasis)",
        inverse: "var(--color-text-inverse)",
        focus: "var(--color-focus-ring)",
        subtle: "var(--color-border-subtle)",
        strong: "var(--color-border-strong)",
        success: "var(--color-status-success)",
        warning: "var(--color-status-warning)",
        error: "var(--color-status-error)",
        info: "var(--color-status-info)",
        ai: "var(--color-status-ai)",
        attention: "var(--color-status-attention)",
        "info-soft": "var(--color-bg-info-soft)",
        "ai-soft": "var(--color-bg-ai-soft)",
        "error-soft": "var(--color-bg-error-soft)",
        "success-soft": "var(--color-bg-success-soft)",
        "attention-soft": "var(--color-bg-attention-soft)",
        "info-strong": "var(--color-bg-info-strong)",
        "ai-strong": "var(--color-bg-ai-strong)",
        "error-strong": "var(--color-bg-error-strong)",
        "success-strong": "var(--color-bg-success-strong)",
        "attention-strong": "var(--color-bg-attention-strong)",
        "accent-primary": "var(--color-accent-primary)",
        "accent-hover": "var(--color-accent-hover)",
        "accent-soft": "var(--color-accent-soft)",
        "accent-secondary": "var(--color-accent-secondary)",
        "accent-muted": "var(--color-accent-muted)",
        bg: {
          base: "var(--color-bg-base)",
          panel: "var(--color-bg-panel)",
          elevated: "var(--color-bg-elevated)",
          surface: "var(--color-bg-surface)",
          overlay: "var(--color-bg-overlay)",
        },
        text: {
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          "emphasis-soft": "var(--color-text-emphasis-soft)",
          emphasis: "var(--color-text-emphasis)",
          inverse: "var(--color-text-inverse)",
        },
        accent: {
          primary: "var(--color-accent-primary)",
          hover: "var(--color-accent-hover)",
          soft: "var(--color-accent-soft)",
          secondary: "var(--color-accent-secondary)",
          muted: "var(--color-accent-muted)",
        },
        border: {
          DEFAULT: "var(--color-border-subtle)",
          subtle: "var(--color-border-subtle)",
          strong: "var(--color-border-strong)",
          accent: "var(--color-border-accent)",
        },
        input: "var(--color-border-strong)",
        ring: "var(--color-focus-ring)",
        status: {
          success: "var(--color-status-success)",
          warning: "var(--color-status-warning)",
          error: "var(--color-status-error)",
          info: "var(--color-status-info)",
          ai: "var(--color-status-ai)",
          attention: "var(--color-status-attention)",
        },
      },
      borderRadius: {
        xs: "var(--radius-xs)",     // 2px
        sm: "var(--radius-sm)",     // 4px
        md: "var(--radius-md)",     // 8px — 主力圆角
        lg: "var(--radius-lg)",     // 12px — 封顶圆角
        full: "var(--radius-full)", // 999px
        // 已删除: xl(24px), 2xl(24px) — 超出 12px 上限
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        card: "var(--shadow-card)",
        dialog: "var(--shadow-dialog)",
        inset: "var(--shadow-inset)",
        panel: "var(--shadow-panel)",
        elevated: "var(--shadow-elevated)",
        "focus-ring": "var(--shadow-focus-ring)",
        // accent-glow-sm 已删除 — 与「禁止品牌色 glow」规则矛盾
        "info-sm": "var(--shadow-info-sm)",
        "ai-sm": "var(--shadow-ai-sm)",
        "error-sm": "var(--shadow-error-sm)",
        "success-sm": "var(--shadow-success-sm)",
        "attention-sm": "var(--shadow-attention-sm)",
      },
      zIndex: {
        base: "0",
        sticky: "10",
        dropdown: "50",
        sidebar: "90",
        modal: "100",
        lightbox: "110",
        toast: "120",
        tooltip: "130",
      },
      maxWidth: {
        content: "var(--layout-content-max-width)",
        workbench: "var(--layout-width-workbench)",
        list: "var(--layout-width-list)",
        form: "var(--layout-width-form)",
      },
      spacing: {
        "admin-sidebar": "var(--layout-admin-sidebar-width)",
        "sidebar-expanded": "var(--layout-sidebar-expanded)",
        "sidebar-collapsed": "var(--layout-sidebar-collapsed)",
        topbar: "var(--layout-topbar-height)",
      },
      width: {
        "admin-sidebar": "var(--layout-admin-sidebar-width)",
        "sidebar-expanded": "var(--layout-sidebar-expanded)",
        "sidebar-collapsed": "var(--layout-sidebar-collapsed)",
        "icon-xs": "var(--icon-xs)",
        "icon-sm": "var(--icon-sm)",
        "icon-md": "var(--icon-md)",
        "icon-lg": "var(--icon-lg)",
      },
      height: {
        topbar: "var(--layout-topbar-height)",
        "icon-xs": "var(--icon-xs)",
        "icon-sm": "var(--icon-sm)",
        "icon-md": "var(--icon-md)",
        "icon-lg": "var(--icon-lg)",
      },
      transitionDuration: {
        fast: "var(--motion-fast)",
        base: "var(--motion-base)",
        slow: "var(--motion-slow)",
      },
      fontSize: {
        // 流体排版：对应 globals.css 中的 clamp token
        micro: ["var(--text-micro)", { lineHeight: "1.2" }],
        label: ["var(--text-label)", { lineHeight: "1.3" }],
        caption: ["var(--text-caption)", { lineHeight: "1.4" }],
      },
    },
  },
  plugins: [],
};

export default config;
