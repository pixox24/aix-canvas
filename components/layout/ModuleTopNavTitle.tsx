import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const MODULE_TOP_NAV_SUBNAV_OFFSET_CLASS = "lg:pl-[208px] lg:pr-1";

export default function ModuleTopNavTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-[68px] items-center justify-center px-10",
        className
      )}
    >
      <h1 className="truncate text-[0.8rem] font-normal leading-none text-[#e1e1e1]">
        {children}
      </h1>
    </div>
  );
}
