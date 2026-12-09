import type { Node } from "@xyflow/react";
import type { ArchivedImportedImageSource } from "@/lib/canvas-space/image-import";

type LegacyDataUrlFieldPath = Array<string | number>;

export type CanvasLegacyDataUrlMigrationItem = {
  id: string;
  nodeId: string;
  dataUrl: string;
  fileName: string;
  path: LegacyDataUrlFieldPath;
  assetPath: LegacyDataUrlFieldPath;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDataImageUrl(value: unknown): value is string {
  return typeof value === "string" && value.trim().startsWith("data:image/");
}

export function hasCanvasLegacyDataUrlCandidates(nodes: Node[]) {
  for (const node of nodes) {
    if (!isRecord(node.data)) {
      continue;
    }

    if (JSON.stringify(node.data).includes("data:image/")) {
      return true;
    }
  }

  return false;
}

function hasAssetRef(value: unknown) {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (typeof value.mediaAssetId === "string" && value.mediaAssetId.trim()) ||
    (typeof value.generationId === "string" && value.generationId.trim())
  );
}

function getAtPath(value: unknown, path: LegacyDataUrlFieldPath): unknown {
  let current = value;
  for (const segment of path) {
    if (typeof segment === "number") {
      if (!Array.isArray(current)) {
        return undefined;
      }
      current = current[segment];
      continue;
    }

    if (!isRecord(current)) {
      return undefined;
    }
    current = current[segment];
  }

  return current;
}

function setAtPath(
  value: unknown,
  path: LegacyDataUrlFieldPath,
  nextValue: unknown
): unknown {
  if (path.length === 0) {
    return nextValue;
  }

  const [segment, ...rest] = path;
  if (typeof segment === "number") {
    const input = Array.isArray(value) ? value : [];
    const output = [...input];
    output[segment] = setAtPath(output[segment], rest, nextValue);
    return output;
  }

  const input = isRecord(value) ? value : {};
  return {
    ...input,
    [segment]: setAtPath(input[segment], rest, nextValue),
  };
}

function buildMigrationId(nodeId: string, path: LegacyDataUrlFieldPath) {
  return `${nodeId}:${path.join(".")}`;
}

function pushMigrationItem({
  items,
  seenDataUrls,
  node,
  dataUrl,
  fileName,
  path,
  assetPath,
}: {
  items: CanvasLegacyDataUrlMigrationItem[];
  seenDataUrls: Set<string>;
  node: Node;
  dataUrl: string;
  fileName: string;
  path: LegacyDataUrlFieldPath;
  assetPath: LegacyDataUrlFieldPath;
}) {
  if (seenDataUrls.has(dataUrl)) {
    return;
  }

  seenDataUrls.add(dataUrl);
  items.push({
    id: buildMigrationId(node.id, path),
    nodeId: node.id,
    dataUrl,
    fileName,
    path,
    assetPath,
  });
}

export function buildCanvasLegacyDataUrlMigrationPlan(nodes: Node[]) {
  const items: CanvasLegacyDataUrlMigrationItem[] = [];

  for (const node of nodes) {
    if (!isRecord(node.data)) {
      continue;
    }

    const seenDataUrls = new Set<string>();
    const data = node.data;
    const primaryAsset = data.imageAsset;
    const primaryDataUrl =
      isDataImageUrl(data.imageSrc) ||
      isDataImageUrl(data.image) ||
      isDataImageUrl(data.preview)
        ? ((data.imageSrc ?? data.image ?? data.preview) as string)
        : null;

    if (primaryDataUrl && !hasAssetRef(primaryAsset)) {
      pushMigrationItem({
        items,
        seenDataUrls,
        node,
        dataUrl: primaryDataUrl,
        fileName: `${node.id}.png`,
        path: ["imageSrc"],
        assetPath: ["imageAsset"],
      });
    }

    if (Array.isArray(data.images)) {
      data.images.forEach((item, index) => {
        if (!isRecord(item) || !isDataImageUrl(item.imageSrc)) {
          return;
        }

        if (hasAssetRef(item.imageAsset)) {
          return;
        }

        pushMigrationItem({
          items,
          seenDataUrls,
          node,
          dataUrl: item.imageSrc,
          fileName: `${node.id}-${typeof item.id === "string" ? item.id : `image-${index + 1}`}.png`,
          path: ["images", index, "imageSrc"],
          assetPath: ["images", index, "imageAsset"],
        });
      });
    }

    for (const field of ["sourceImage", "localImage"] as const) {
      const assetField = `${field}Asset`;
      if (isDataImageUrl(data[field]) && !hasAssetRef(data[assetField])) {
        pushMigrationItem({
          items,
          seenDataUrls,
          node,
          dataUrl: data[field],
          fileName: `${node.id}-${field === "localImage" ? "local" : "source"}.png`,
          path: [field],
          assetPath: [assetField],
        });
      }
    }

    if (
      data.frozenOutputKind === "image" &&
      isDataImageUrl(data.frozenOutput) &&
      !hasAssetRef(data.frozenOutputAsset)
    ) {
      pushMigrationItem({
        items,
        seenDataUrls,
        node,
        dataUrl: data.frozenOutput,
        fileName: `${node.id}-frozen.png`,
        path: ["frozenOutput"],
        assetPath: ["frozenOutputAsset"],
      });
    }
  }

  return items;
}

export function applyCanvasLegacyDataUrlMigration({
  nodes,
  item,
  archived,
}: {
  nodes: Node[];
  item: CanvasLegacyDataUrlMigrationItem;
  archived: ArchivedImportedImageSource;
}) {
  return nodes.map((node) => {
    if (node.id !== item.nodeId || !isRecord(node.data)) {
      return node;
    }

    if (getAtPath(node.data, item.path) !== item.dataUrl) {
      return node;
    }

    let nextData = setAtPath(
      node.data,
      item.path,
      archived.imageUrl
    ) as Record<string, unknown>;
    nextData = setAtPath(
      nextData,
      item.assetPath,
      archived.imageAsset
    ) as Record<string, unknown>;

    const isPrimaryImage =
      item.path.length === 1 &&
      (item.path[0] === "imageSrc" ||
        item.path[0] === "image" ||
        item.path[0] === "preview");
    if (isPrimaryImage) {
      for (const key of ["imageSrc", "image", "preview"]) {
        if (nextData[key] === item.dataUrl) {
          nextData[key] = archived.imageUrl;
        }
      }
    }

    return {
      ...node,
      data: nextData,
    };
  });
}
