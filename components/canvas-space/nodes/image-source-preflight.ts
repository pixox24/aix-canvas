"use client";

import { useCallback } from "react";
import { useStore, type Edge } from "@xyflow/react";
import { isCanvasEdgeFrozen } from "@/lib/canvas-space/edge-state";
import {
  getImageToPromptRunBlockReason,
} from "@/lib/canvas-space/image-to-prompt-instruction";
import {
  filterCanvasModelsByTemplateType,
  filterCanvasModelsByUseCase,
} from "@/lib/canvas-space/model-capabilities";
import type { CanvasAIModelOption } from "@/lib/canvas-space/ai-model-options";
import {
  normalizeImageGeneratorNodeData,
} from "@/lib/canvas-space/image-generator-schema";
import {
  getCanvasImageOutput,
  getCanvasTextOutput,
  getFrozenCanvasNodeOutput,
  type CanvasEdgeLike,
  type CanvasNodeLike,
} from "@/lib/canvas-space/run-modes";
import type { FrontendModelConfig } from "@/lib/model-config";
import {
  getImageEditRunDisabledReason,
  resolveImageEditCurrentPrompt,
} from "@/components/canvas-space/nodes/image-edit/useImageEditRunner";
import { getImageGeneratorRunDisabledReason } from "@/components/canvas-space/nodes/image-generator/useImageGeneratorRunner";
import {
  getMediaTransformRunDisabledReason,
} from "@/components/canvas-space/nodes/media-transform/useMediaTransformRunner";
import {
  getPromptGeneratorRunDisabledReason,
  resolvePromptGeneratorCurrentPrompt,
} from "@/components/canvas-space/nodes/prompt-generator/usePromptGeneratorResolvedInputs";
import {
  getTextNodeRunDisabledReason,
  resolveTextNodeCurrentText,
} from "@/components/canvas-space/nodes/text/useTextNodeResolvedInputs";

const IMAGE_TOOLS_MISSING_SOURCE_MESSAGE =
  "Add or connect an image before running Image Tools.";

type OutputKind = "image" | "text";

type OutputReadiness = {
  canProduce: boolean;
  reason: string | null;
};

type OutputReadinessContext = {
  edges: readonly CanvasEdgeLike[];
  nodesById: Map<string, CanvasNodeLike>;
  models: readonly FrontendModelConfig[];
  aiModels: readonly CanvasAIModelOption[];
};

type ImageSourcePreflightSnapshot = {
  edges: CanvasEdgeLike[];
  nodes: CanvasNodeLike[];
};

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : "";
}

function readNullableString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function readStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0,
  );
}

function readRecord(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function describeUpstreamNode(node: CanvasNodeLike | null | undefined) {
  const label =
    readNullableString(node?.data?.label) ??
    readNullableString(node?.data?.title) ??
    null;

  if (label) {
    return label;
  }

  switch (node?.type) {
    case "image":
      return "Upstream Image";
    case "imageAsset":
      return "Upstream Image Asset";
    case "imageEdit":
      return "Upstream Image Edit";
    case "imageTools":
      return "Upstream Image Tools";
    case "imageUpscale":
      return "Upstream Image Upscale";
    case "backgroundRemoval":
      return "Upstream Background Removal";
    case "imageFrame":
      return "Upstream Image Frame";
    case "text":
      return "Upstream Text";
    case "promptGenerator":
      return "Upstream Prompt Generator";
    case "imageToPrompt":
      return "Upstream Image To Prompt";
    default:
      return "Upstream node";
  }
}

function prefixUpstreamReason(
  node: CanvasNodeLike | null | undefined,
  reason: string | null,
) {
  if (!reason) {
    return `${describeUpstreamNode(node)} is not ready.`;
  }

  if (/^upstream\b/i.test(reason)) {
    return reason;
  }

  return `${describeUpstreamNode(node)}: ${reason}`;
}

function getIncomingEdges(
  context: OutputReadinessContext,
  targetNodeId: string,
  targetHandle: string,
) {
  return context.edges.filter(
    (edge) => edge.target === targetNodeId && edge.targetHandle === targetHandle,
  );
}

function resolveConnectedOutputs(input: {
  nodeId: string;
  targetHandle: string;
  kind: OutputKind;
  context: OutputReadinessContext;
  path: readonly string[];
}): { outputs: string[]; reason: string | null; hasConnections: boolean } {
  const sourceEdges = getIncomingEdges(
    input.context,
    input.nodeId,
    input.targetHandle,
  );

  if (sourceEdges.length === 0) {
    return { outputs: [], reason: null, hasConnections: false };
  }

  const outputs: string[] = [];

  for (const edge of sourceEdges) {
    const sourceNode = input.context.nodesById.get(edge.source) ?? null;
    const readiness =
      input.kind === "image"
        ? resolveImageNodeOutputReadiness(edge.source, input.context, input.path)
        : resolveTextNodeOutputReadiness(edge.source, input.context, input.path);

    if (!readiness.canProduce) {
      return {
        outputs: [],
        reason: prefixUpstreamReason(sourceNode, readiness.reason),
        hasConnections: true,
      };
    }

    if (input.kind === "image") {
      const output = getCanvasImageOutput(sourceNode as CanvasNodeLike);
      if (output) {
        outputs.push(output);
      } else {
        return {
          outputs: [],
          reason: prefixUpstreamReason(
            sourceNode,
            "did not return an image output.",
          ),
          hasConnections: true,
        };
      }
      continue;
    }

    const output = getCanvasTextOutput(sourceNode as CanvasNodeLike);
    if (output) {
      outputs.push(output);
      continue;
    }

    return {
      outputs: [],
      reason: prefixUpstreamReason(sourceNode, "did not return text output."),
      hasConnections: true,
    };
  }

  return {
    outputs,
    reason: outputs.length > 0 ? null : "Connected upstream nodes returned no output.",
    hasConnections: true,
  };
}

function resolveSelectedImageModel(
  models: readonly FrontendModelConfig[],
  modelId: string | null,
) {
  const imageModels = filterCanvasModelsByUseCase(
    [...models],
    "image_generate",
  );

  return (
    imageModels.find((model) => model.id === modelId) ??
    imageModels[0] ??
    null
  );
}

function resolveSelectedImageEditModel(
  models: readonly FrontendModelConfig[],
  modelId: string | null,
) {
  const imageModels = filterCanvasModelsByUseCase([...models], "image_edit");

  return (
    imageModels.find((model) => model.id === modelId) ??
    imageModels[0] ??
    null
  );
}

function resolveSelectedTemplateModel(
  models: readonly FrontendModelConfig[],
  templateType: "background_removal" | "image_upscale",
  modelId: string | null,
) {
  const imageModels = filterCanvasModelsByTemplateType([...models], templateType);

  return (
    imageModels.find((model) => model.id === modelId) ??
    imageModels[0] ??
    null
  );
}

function areCanvasEdgesEqual(
  left: readonly CanvasEdgeLike[],
  right: readonly CanvasEdgeLike[],
) {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    const leftEdge = left[index];
    const rightEdge = right[index];

    if (
      leftEdge.id !== rightEdge.id ||
      leftEdge.source !== rightEdge.source ||
      leftEdge.target !== rightEdge.target ||
      leftEdge.sourceHandle !== rightEdge.sourceHandle ||
      leftEdge.targetHandle !== rightEdge.targetHandle
    ) {
      return false;
    }
  }

  return true;
}

function areCanvasNodesEqual(
  left: readonly CanvasNodeLike[],
  right: readonly CanvasNodeLike[],
) {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    const leftNode = left[index];
    const rightNode = right[index];

    if (
      leftNode.id !== rightNode.id ||
      leftNode.type !== rightNode.type ||
      leftNode.data !== rightNode.data
    ) {
      return false;
    }
  }

  return true;
}

const EMPTY_PREFLIGHT_SNAPSHOT: ImageSourcePreflightSnapshot = {
  edges: [],
  nodes: [],
};

function areImageSourcePreflightSnapshotsEqual(
  left: ImageSourcePreflightSnapshot,
  right: ImageSourcePreflightSnapshot,
) {
  if (left === right) return true;
  return (
    areCanvasEdgesEqual(left.edges, right.edges) &&
    areCanvasNodesEqual(left.nodes, right.nodes)
  );
}

export function useCanvasImageSourcePreflightSnapshot(
  targetNodeId: string,
  enabled = true,
) {
  const selector = useCallback(
    (state: {
      connectionLookup: Map<string, Map<string, { edgeId: string }>>;
      edgeLookup: Map<string, Edge>;
      nodeLookup: Map<string, { internals: { userNode: CanvasNodeLike } }>;
    }): ImageSourcePreflightSnapshot => {
      if (!enabled) {
        return EMPTY_PREFLIGHT_SNAPSHOT;
      }

      const directTargetConnections = state.connectionLookup.get(
        `${targetNodeId}-target`,
      );
      if (!directTargetConnections || directTargetConnections.size === 0) {
        return EMPTY_PREFLIGHT_SNAPSHOT;
      }

      const queue = [targetNodeId];
      const visitedNodeIds = new Set<string>([targetNodeId]);
      const edges: CanvasEdgeLike[] = [];
      const nodes: CanvasNodeLike[] = [];
      const seenEdgeIds = new Set<string>();
      const nodeIds = new Set<string>();

      while (queue.length > 0) {
        const currentNodeId = queue.pop();
        if (!currentNodeId) {
          continue;
        }

        const incomingConnections = state.connectionLookup.get(
          `${currentNodeId}-target`,
        );
        if (!incomingConnections || incomingConnections.size === 0) {
          continue;
        }

        for (const conn of incomingConnections.values()) {
          if (seenEdgeIds.has(conn.edgeId)) {
            continue;
          }
          seenEdgeIds.add(conn.edgeId);

          const edge = state.edgeLookup.get(conn.edgeId);
          if (!edge || isCanvasEdgeFrozen(edge) || edge.target !== currentNodeId) {
            continue;
          }

          edges.push(edge);

          const sourceNode =
            state.nodeLookup.get(edge.source)?.internals.userNode ?? null;
          if (sourceNode && !nodeIds.has(sourceNode.id)) {
            nodeIds.add(sourceNode.id);
            nodes.push(sourceNode);
          }

          if (!visitedNodeIds.has(edge.source)) {
            visitedNodeIds.add(edge.source);
            queue.push(edge.source);
          }
        }
      }

      return edges.length > 0 ? { edges, nodes } : EMPTY_PREFLIGHT_SNAPSHOT;
    },
    [enabled, targetNodeId],
  );

  return useStore(selector, areImageSourcePreflightSnapshotsEqual);
}

function resolveTextNodeOutputReadiness(
  nodeId: string,
  context: OutputReadinessContext,
  path: readonly string[] = [],
): OutputReadiness {
  if (path.includes(nodeId)) {
    return {
      canProduce: false,
      reason: `Canvas pipeline contains a cycle: ${[...path, nodeId].join(" -> ")}`,
    };
  }

  const node = context.nodesById.get(nodeId) ?? null;
  if (!node) {
    return { canProduce: false, reason: "Connected upstream node is unavailable." };
  }

  const frozenOutput = getFrozenCanvasNodeOutput(node, "text-in");
  if (frozenOutput || getCanvasTextOutput(node)) {
    return { canProduce: true, reason: null };
  }

  const nextPath = [...path, nodeId];
  const data = readRecord(node.data);

  switch (node.type) {
    case "text": {
      const connectedText = resolveConnectedOutputs({
        nodeId,
        targetHandle: "in",
        kind: "text",
        context,
        path: nextPath,
      });
      const currentText = resolveTextNodeCurrentText({
        hasUpstreamText: connectedText.hasConnections,
        connectedTextInputs: connectedText.outputs,
        localText: readString(data.text),
      });
      const disabledReason =
        connectedText.reason ??
        getTextNodeRunDisabledReason({
          isRunning: false,
          text: currentText,
          textSource: connectedText.hasConnections ? "upstream" : "local",
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    case "promptGenerator": {
      const connectedText = resolveConnectedOutputs({
        nodeId,
        targetHandle: "text-in",
        kind: "text",
        context,
        path: nextPath,
      });
      const currentPrompt = resolvePromptGeneratorCurrentPrompt({
        hasUpstreamText: connectedText.hasConnections,
        connectedTextInputs: connectedText.outputs,
        localPrompt: readString(data.prompt),
      });
      const disabledReason =
        connectedText.reason ??
        getPromptGeneratorRunDisabledReason({
          isRunning: false,
          prompt: currentPrompt,
          promptSource: connectedText.hasConnections ? "upstream" : "local",
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    case "imageToPrompt": {
      const connectedImages = resolveConnectedOutputs({
        nodeId,
        targetHandle: "img-in",
        kind: "image",
        context,
        path: nextPath,
      });
      const localSourceImage =
        readNullableString(data.sourceImage) ?? readStringArray(data.sourceImages)[0] ?? null;
      const currentImage = connectedImages.outputs[0] ?? localSourceImage ?? null;
      const selectedModel =
        context.aiModels.find((model) => model.modelKey === readNullableString(data.modelKey)) ??
        context.aiModels[0] ??
        null;
      const disabledReason =
        connectedImages.reason ??
        getImageToPromptRunBlockReason({
          image: currentImage,
          hasModel: Boolean(selectedModel),
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    default:
      return {
        canProduce: false,
        reason: `${describeUpstreamNode(node)} cannot produce text output.`,
      };
  }
}

function resolveImageNodeOutputReadiness(
  nodeId: string,
  context: OutputReadinessContext,
  path: readonly string[] = [],
): OutputReadiness {
  if (path.includes(nodeId)) {
    return {
      canProduce: false,
      reason: `Canvas pipeline contains a cycle: ${[...path, nodeId].join(" -> ")}`,
    };
  }

  const node = context.nodesById.get(nodeId) ?? null;
  if (!node) {
    return { canProduce: false, reason: "Connected upstream node is unavailable." };
  }

  const frozenOutput = getFrozenCanvasNodeOutput(node, "img-in");
  if (frozenOutput || getCanvasImageOutput(node)) {
    return { canProduce: true, reason: null };
  }

  const nextPath = [...path, nodeId];
  const data = readRecord(node.data);

  switch (node.type) {
    case "imageAsset":
      return {
        canProduce: false,
        reason: "This image asset has no image output yet.",
      };

    case "imageFrame":
      return {
        canProduce: false,
        reason: "This image frame has no image output yet.",
      };

    case "image": {
      const connectedText = resolveConnectedOutputs({
        nodeId,
        targetHandle: "text-in",
        kind: "text",
        context,
        path: nextPath,
      });
      const nodeData = normalizeImageGeneratorNodeData(data);
      const prompt =
        connectedText.outputs.length > 0
          ? connectedText.outputs.join("\n\n")
          : connectedText.hasConnections
            ? ""
            : nodeData.prompt;
      const promptSource = connectedText.hasConnections ? "upstream" : "local";
      const disabledReason =
        connectedText.reason ??
        getImageGeneratorRunDisabledReason({
          isRunning: false,
          prompt,
          promptSource,
          model: resolveSelectedImageModel(
            context.models,
            nodeData.modelId ?? null,
          ),
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    case "imageEdit": {
      const connectedText = resolveConnectedOutputs({
        nodeId,
        targetHandle: "text-in",
        kind: "text",
        context,
        path: nextPath,
      });
      const connectedImages = resolveConnectedOutputs({
        nodeId,
        targetHandle: "img-in",
        kind: "image",
        context,
        path: nextPath,
      });
      const localSourceImages = [
        ...readStringArray(data.sourceImages),
        ...[
          readNullableString(data.sourceImage),
          readNullableString(data.imageSrc),
        ].filter((value): value is string => Boolean(value)),
      ];
      const currentPrompt = resolveImageEditCurrentPrompt({
        hasUpstreamText: connectedText.hasConnections,
        connectedTextInputs: connectedText.outputs,
        localPrompt: readString(data.prompt),
      });
      const currentSourceImages =
        connectedImages.outputs.length > 0
          ? connectedImages.outputs
          : localSourceImages;
      const currentSourceImage = currentSourceImages[0] ?? null;
      const disabledReason =
        connectedText.reason ??
        connectedImages.reason ??
        getImageEditRunDisabledReason({
          isRunning: false,
          prompt: currentPrompt,
          hasUpstreamText: connectedText.hasConnections,
          hasSourceImage: Boolean(currentSourceImage),
          model: resolveSelectedImageEditModel(
            context.models,
            readNullableString(data.modelId),
          ),
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    case "imageTools": {
      const localImage = readNullableString(data.localImage);
      if (localImage) {
        return { canProduce: true, reason: null };
      }

      const sourceEdges = getIncomingEdges(context, nodeId, "img-in");
      if (sourceEdges.length === 0) {
        return {
          canProduce: false,
          reason: IMAGE_TOOLS_MISSING_SOURCE_MESSAGE,
        };
      }

      let firstReason: string | null = null;

      for (const edge of sourceEdges) {
        const readiness = resolveImageNodeOutputReadiness(
          edge.source,
          context,
          nextPath,
        );

        if (readiness.canProduce) {
          return { canProduce: true, reason: null };
        }

        if (!firstReason) {
          const sourceNode = context.nodesById.get(edge.source) ?? null;
          firstReason = prefixUpstreamReason(sourceNode, readiness.reason);
        }
      }

      return {
        canProduce: false,
        reason: firstReason ?? IMAGE_TOOLS_MISSING_SOURCE_MESSAGE,
      };
    }

    case "imageUpscale":
    case "backgroundRemoval": {
      const connectedImages = resolveConnectedOutputs({
        nodeId,
        targetHandle: "img-in",
        kind: "image",
        context,
        path: nextPath,
      });
      const localImage =
        readNullableString(data.localImage) ??
        readNullableString(data.sourceImage) ??
        readNullableString(data.imageSrc);
      const currentImage = connectedImages.outputs[0] ?? localImage ?? null;
      const selectedModel =
        node.type === "imageUpscale"
          ? resolveSelectedTemplateModel(
              context.models,
              "image_upscale",
              readNullableString(data.modelId),
            )
          : resolveSelectedTemplateModel(
              context.models,
              "background_removal",
              readNullableString(data.modelId),
            );
      const disabledReason =
        connectedImages.reason ??
        getMediaTransformRunDisabledReason({
          isRunning: false,
          hasSourceImage: Boolean(currentImage),
          hasModel: Boolean(selectedModel),
          missingSourceMessage:
            node.type === "imageUpscale"
              ? "Add or connect an image before upscaling."
              : "Add or connect an image before removing the background.",
          missingModelMessage:
            node.type === "imageUpscale"
              ? "Publish an image upscale model before running this node."
              : "Publish a background removal model before running this node.",
        });

      return {
        canProduce: disabledReason === null,
        reason: disabledReason,
      };
    }

    default:
      return {
        canProduce: false,
        reason: `${describeUpstreamNode(node)} cannot produce an image output.`,
      };
  }
}

export function resolveImageToolsSourceReadiness(input: {
  nodeId: string;
  localImage: string | null;
  nodes: readonly CanvasNodeLike[];
  edges: readonly CanvasEdgeLike[];
  models: readonly FrontendModelConfig[];
  aiModels: readonly CanvasAIModelOption[];
}) {
  if (input.localImage) {
    return {
      hasRunnableImageSource: true,
      disabledReason: null,
    };
  }

  const context: OutputReadinessContext = {
    edges: input.edges,
    nodesById: new Map(input.nodes.map((node) => [node.id, node])),
    models: input.models,
    aiModels: input.aiModels,
  };
  const sourceEdges = getIncomingEdges(context, input.nodeId, "img-in");

  if (sourceEdges.length === 0) {
    return {
      hasRunnableImageSource: false,
      disabledReason: IMAGE_TOOLS_MISSING_SOURCE_MESSAGE,
    };
  }

  let firstReason: string | null = null;

  for (const edge of sourceEdges) {
    const readiness = resolveImageNodeOutputReadiness(edge.source, context, [
      input.nodeId,
    ]);

    if (readiness.canProduce) {
      return {
        hasRunnableImageSource: true,
        disabledReason: null,
      };
    }

    if (!firstReason) {
      const sourceNode = context.nodesById.get(edge.source) ?? null;
      firstReason = prefixUpstreamReason(sourceNode, readiness.reason);
    }
  }

  return {
    hasRunnableImageSource: false,
    disabledReason: firstReason ?? IMAGE_TOOLS_MISSING_SOURCE_MESSAGE,
  };
}
