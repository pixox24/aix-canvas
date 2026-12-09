import * as React from "react";
import { cn } from "@/lib/utils";

export type SkeletonTone = "subtle" | "neutral" | "strong";

const toneClasses: Record<SkeletonTone, string> = {
  subtle: "bg-white/[0.05]",
  neutral: "bg-white/[0.06]",
  strong: "bg-white/[0.08]",
};

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: SkeletonTone;
}

const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, tone = "neutral", ...props }, ref) => {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={cn(
          "animate-pulse rounded-md motion-reduce:animate-none",
          toneClasses[tone],
          className
        )}
        {...props}
      />
    );
  }
);

Skeleton.displayName = "Skeleton";

export default Skeleton;
