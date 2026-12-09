"use client";

import type {
  CanvasAssetDetail,
  CanvasAssetSummary,
} from "@/lib/canvas-space/canvas-asset-types";
import type { CanvasCloudSnapshot } from "@/lib/canvas-space/cloud-snapshot";
import { IndexedDbCanvasStorageAdapter } from "@/lib/local-store/indexeddb-adapter";
import type { CanvasExportMode } from "@/lib/local-store/types";

export interface CanvasStorageAdapter {
  listProjects(): Promise<CanvasAssetSummary[]>;
  getProject(id: string): Promise<CanvasAssetDetail | null>;
  createProject(input: {
    name: string;
    snapshot: CanvasCloudSnapshot;
    description?: string | null;
    coverMediaId?: string | null;
  }): Promise<CanvasAssetDetail>;
  updateProject(
    id: string,
    input: {
      name: string;
      snapshot: CanvasCloudSnapshot;
      expectedVersionNumber?: number | null;
    }
  ): Promise<CanvasAssetDetail>;
  renameProject(id: string, name: string): Promise<CanvasAssetSummary>;
  duplicateProject(id: string): Promise<CanvasAssetDetail>;
  deleteProject(id: string): Promise<void>;
  updateProjectCover(id: string, coverDataUrl: string): Promise<CanvasAssetSummary>;
  exportProjectToFile(
    id: string,
    mode: CanvasExportMode
  ): Promise<{ filename: string; embeddedMediaCount: number }>;
  exportSnapshotToFile(input: {
    name: string;
    snapshot: CanvasCloudSnapshot;
    mode: CanvasExportMode;
    coverMediaId?: string | null;
  }): Promise<{ filename: string; embeddedMediaCount: number }>;
  importProjectFromJson(
    rawJson: string,
    options?: { fallbackName?: string }
  ): Promise<{ asset: CanvasAssetDetail; importedMediaCount: number }>;
  importProjectFromFile(
    file: Blob,
    options?: { fallbackName?: string }
  ): Promise<{ asset: CanvasAssetDetail; importedMediaCount: number }>;
}

let activeStorageAdapter: CanvasStorageAdapter =
  new IndexedDbCanvasStorageAdapter();

export function getCanvasStorageAdapter(): CanvasStorageAdapter {
  return activeStorageAdapter;
}

export function setCanvasStorageAdapter(adapter: CanvasStorageAdapter) {
  activeStorageAdapter = adapter;
}
