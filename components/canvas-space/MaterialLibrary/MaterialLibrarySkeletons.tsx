import Skeleton from "@/components/ui/primitives/Skeleton";

export function MaterialHistorySkeleton() {
  return (
    <div className="flex flex-col gap-[12px]" aria-hidden="true">
      {Array.from({ length: 2 }).map((_, groupIndex) => (
        <div key={groupIndex}>
          <div className="flex h-[32px] items-center">
            <Skeleton className="h-3 w-20" tone="subtle" />
          </div>
          <div
            className="grid gap-[8px] pb-[8px]"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(135px, 1fr))" }}
          >
            {Array.from({ length: 8 }).map((__, itemIndex) => (
              <Skeleton
                key={`${groupIndex}-${itemIndex}`}
                className="aspect-[135/135] rounded-[16px]"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MaterialUploadSkeleton() {
  return (
    <div
      className="grid gap-[8px]"
      style={{ gridTemplateColumns: "repeat(auto-fill, minmax(135px, 1fr))" }}
      aria-hidden="true"
    >
      {Array.from({ length: 12 }).map((_, index) => (
        <Skeleton key={index} className="aspect-[135/135] rounded-[16px]" />
      ))}
    </div>
  );
}
