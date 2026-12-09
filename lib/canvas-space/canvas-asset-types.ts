import type { CanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";

export type CanvasAssetSummary = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  latestVersionId: string | null;
  thumbnailObjectKey: string | null;
  thumbnailUrl: string | null;
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  byteSize: number;
  versionNumber: number | null;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
};

export type CanvasAssetDetail = CanvasAssetSummary & {
  snapshot: CanvasCloudSnapshot;
};
