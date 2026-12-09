import type { ReactNode } from "react";
import ModuleTopNavTitle from "@/components/layout/ModuleTopNavTitle";
import { cn } from "@/lib/utils";

export default function PageShell({
  title,
  titleTrackClassName,
  scrollable = true,
  children,
}: {
  title?: string;
  titleTrackClassName?: string;
  scrollable?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-[#121212] text-primary">
      <div className="absolute inset-2 flex flex-col overflow-hidden rounded-xl bg-elevated md:inset-3 md:rounded-2xl">
        {title && (
          <header className="shrink-0">
            <ModuleTopNavTitle className={titleTrackClassName}>
              {title}
            </ModuleTopNavTitle>
          </header>
        )}

        <div
          className={cn(
            "min-h-0 flex-1",
            scrollable
              ? "flex flex-col overflow-y-auto p-1 pt-0"
              : "overflow-hidden"
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
