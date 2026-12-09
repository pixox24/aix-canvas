import { Suspense } from "react";
import { redirect } from "next/navigation";
import CanvasHomePageClient from "@/components/canvas-space/CanvasHomePageClient";
import PageShell from "@/components/layout/PageShell";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams?: Promise<{
    canvasAsset?: string | string[];
  }>;
}

function readSearchParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedSearchParams = await searchParams;
  const canvasAsset = readSearchParamValue(resolvedSearchParams?.canvasAsset);

  if (canvasAsset) {
    redirect(`/editor?canvasAsset=${encodeURIComponent(canvasAsset)}`);
  }

  return (
    <PageShell>
      <Suspense fallback={null}>
        <CanvasHomePageClient />
      </Suspense>
    </PageShell>
  );
}
