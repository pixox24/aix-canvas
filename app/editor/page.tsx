import { Suspense } from "react";
import { redirect } from "next/navigation";
import CanvasSpaceClient from "@/components/canvas-space/CanvasSpaceClient";

export const dynamic = "force-dynamic";

interface CanvasEditorPageProps {
  searchParams?: Promise<{
    canvasAsset?: string | string[];
    new?: string | string[];
    resume?: string | string[];
  }>;
}

function readSearchParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CanvasEditorPage({
  searchParams,
}: CanvasEditorPageProps) {
  const resolvedSearchParams = await searchParams;
  const canvasAsset = readSearchParamValue(resolvedSearchParams?.canvasAsset);
  const newCanvas = readSearchParamValue(resolvedSearchParams?.new);
  const resume = readSearchParamValue(resolvedSearchParams?.resume);

  if (!canvasAsset && !newCanvas && !resume) {
    redirect("/editor?new=1");
  }

  return (
    <Suspense fallback={null}>
      <CanvasSpaceClient aiModels={[]} models={[]} userId={null} />
    </Suspense>
  );
}
