"use client";

import type { LucideIcon } from "@/components/ui/icons";
import {
  CircleCheck,
  Info,
  TriangleAlert,
  XCircle,
} from "@/components/ui/icons";
import { Toaster } from "sonner";

const TOAST_ICON_CLASS_NAME = "h-4 w-4";

const OOXOO_TOAST_BASE_CLASS =
  "border-[var(--ooxoo-toast-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-[var(--shadow-dialog)]";

const OOXOO_TOAST_STATE_CLASSES = {
  success:
    "[--ooxoo-toast-accent:var(--color-status-success)] [--ooxoo-toast-border:var(--color-border-success)]",
  error:
    "[--ooxoo-toast-accent:var(--color-status-error)] [--ooxoo-toast-border:var(--color-border-error)]",
  info:
    "[--ooxoo-toast-accent:var(--color-status-info)] [--ooxoo-toast-border:var(--color-border-info)]",
  warning:
    "[--ooxoo-toast-accent:var(--color-status-warning)] [--ooxoo-toast-border:var(--color-border-attention)]",
} as const;

function ToastIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden="true" className={TOAST_ICON_CLASS_NAME} />;
}

export default function AppToaster() {
  return (
    <Toaster
      theme="dark"
      position="bottom-center"
      icons={{
        success: <ToastIcon icon={CircleCheck} />,
        error: <ToastIcon icon={XCircle} />,
        info: <ToastIcon icon={Info} />,
        warning: <ToastIcon icon={TriangleAlert} />,
      }}
      toastOptions={{
        style: {
          background: "var(--color-bg-elevated)",
          borderColor: "var(--ooxoo-toast-border)",
          boxShadow: "var(--shadow-dialog)",
        },
        classNames: {
          toast: OOXOO_TOAST_BASE_CLASS,
          title: "text-[var(--color-text-primary)]",
          description: "text-[var(--color-text-secondary)]",
          icon: "text-[var(--ooxoo-toast-accent)]",
          success: OOXOO_TOAST_STATE_CLASSES.success,
          error: OOXOO_TOAST_STATE_CLASSES.error,
          info: OOXOO_TOAST_STATE_CLASSES.info,
          warning: OOXOO_TOAST_STATE_CLASSES.warning,
        },
      }}
    />
  );
}
