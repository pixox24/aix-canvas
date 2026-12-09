"use client";

import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
} from "react";
import { unstable_batchedUpdates } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ReactFlow,
  Background,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Connection,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  BackgroundVariant,
  SelectionMode,
  ViewportPortal,
  useStore,
  useReactFlow,
} from "@xyflow/react";
import { toast } from "sonner";
import { Loader2 } from "@/components/ui/icons";
import {
  AixCanvasMark,
  AixCanvasWordmark,
} from "@/components/layout/AixCanvasLogo";
import ImageNode from "@/components/canvas-space/nodes/ImageNode";
import TextNode from "@/components/canvas-space/nodes/TextNode";
import {
  useEditorActions,
  useEditorTool,
} from "@/components/canvas-space/EditorContext";
import {
  isCanvasConnectionAllowed,
  wouldCreateCanvasConnectionCycle,
} from "@/lib/canvas-space/connection-rules";
import { isStackableCanvasImageNode } from "@/lib/canvas-space/image-stack";
import {
  CANVAS_GROUP_COLORS,
  expandCanvasGroupBounds,
  measureCanvasNodesBounds,
  pinCanvasGroupMembership,
  reconcileExplicitGroupMembershipOnNodeDrop,
  resolveCanvasGroupMembership,
  type CanvasGroup,
  type NodeGroupMembership,
} from "@/lib/canvas-space/groups";
import {
  alignCanvasNodes,
  distributeCanvasNodes,
  type CanvasAlignmentMode,
  type CanvasDistributionAxis,
} from "@/lib/canvas-space/node-alignment";
import {
  buildCanvasStarterTemplateGraph,
  type CanvasStarterTemplateId,
} from "@/lib/canvas-space/starter-templates";
import { computeCanvasAutoLayout } from "@/lib/canvas-space/auto-layout";
import {
  getCanvasNodeMenuItem,
  type CanvasNodeMenuType,
} from "@/components/canvas-space/canvas-node-registry";
import { getCanvasNodeSize } from "@/lib/canvas-space/node-placement";
import { useCanvasRuntime } from "@/components/canvas-space/runtime/CanvasRuntimeContext";
import {
  areSelectedCanvasNodesEqual,
  createInitialNodes,
} from "@/components/canvas-space/canvas-area/canvas-geometry-helpers";
import {
  DEFAULT_VIEWPORT,
  getConnectionEndClientPoint,
} from "@/components/canvas-space/canvas-area/canvas-persistence-helpers";
import {
  collectCanvasNodeDimensionGeometrySamples,
  summarizeCanvasReactFlowChanges,
} from "@/components/canvas-space/canvas-area/canvas-profiler-helpers";
import { CanvasEdgeSelectionBridge } from "@/components/canvas-space/canvas-area/CanvasEdgeSelectionBridge";
import { CanvasStatusControls } from "@/components/canvas-space/canvas-area/CanvasStatusControls";
import { useCanvasClipboardAndImports } from "@/components/canvas-space/canvas-area/useCanvasClipboardAndImports";
import { useCanvasDuplication } from "@/components/canvas-space/canvas-area/useCanvasDuplication";
import { useCanvasGlobalShortcuts } from "@/components/canvas-space/canvas-area/useCanvasGlobalShortcuts";
import { useCanvasGroupEditing } from "@/components/canvas-space/canvas-area/useCanvasGroupEditing";
import { useCanvasHistoryStack } from "@/components/canvas-space/canvas-area/useCanvasHistoryStack";
import { useCanvasMiddleMousePan } from "@/components/canvas-space/canvas-area/useCanvasMiddleMousePan";
import { useCanvasMultiSelectionVisualBounds } from "@/components/canvas-space/canvas-area/useCanvasMultiSelectionVisualBounds";
import { useCanvasNodeSequenceRunner } from "@/components/canvas-space/canvas-area/useCanvasNodeSequenceRunner";
import { useCanvasPersistenceAndSync } from "@/components/canvas-space/canvas-area/useCanvasPersistenceAndSync";
import { useCanvasStackInteractions } from "@/components/canvas-space/canvas-area/useCanvasStackInteractions";
import {
  installCanvasVisualQaBridge,
  isCanvasVisualQaBridgeEnabled,
} from "@/components/canvas-space/canvas-visual-qa-bridge";
import {
  CANVAS_FLOW_MAX_ZOOM,
  CANVAS_FLOW_MIN_ZOOM,
  getCanvasFitViewStrategy,
  getCanvasFitViewViewport,
} from "@/lib/canvas-space/canvas-fit-view";
import { hydrateCanvasRuntimeNodesSizeHints } from "@/lib/canvas-space/node-size-hints";

import CustomEdge from "@/components/canvas-space/edges/CustomEdge";
import ConnectionLine from "@/components/canvas-space/edges/ConnectionLine";
import CanvasContextMenu from "@/components/canvas-space/CanvasContextMenu";
import CanvasProjectTitle, {
  DEFAULT_CANVAS_PROJECT_NAME,
} from "@/components/canvas-space/CanvasProjectTitle";
import ViewportToolbar from "@/components/canvas-space/ViewportToolbar";
import CanvasGroupLayer from "@/components/canvas-space/CanvasGroupLayer";
import CanvasMultiSelectionFrame from "@/components/canvas-space/CanvasMultiSelectionFrame";
import CanvasUserSelectionFrame from "@/components/canvas-space/CanvasUserSelectionFrame";
import MultiSelectionToolbar from "@/components/canvas-space/MultiSelectionToolbar";
import GroupToolbar from "@/components/canvas-space/GroupToolbar";

import ImageFrameNode from "@/components/canvas-space/nodes/ImageFrameNode";
import UploadedImageNode from "@/components/canvas-space/nodes/UploadedImageNode";

const PromptGeneratorNode = dynamic(
  () => import("@/components/canvas-space/nodes/PromptGeneratorNode"),
  { ssr: false },
);
const ImageEditNode = dynamic(
  () => import("@/components/canvas-space/nodes/ImageEditNode"),
  { ssr: false },
);
const ImageToolsNode = dynamic(
  () => import("@/components/canvas-space/nodes/ImageToolsNode"),
  { ssr: false },
);
const ImageUpscaleNode = dynamic(
  () => import("@/components/canvas-space/nodes/ImageUpscaleNode"),
  { ssr: false },
);
const BackgroundRemovalNode = dynamic(
  () => import("@/components/canvas-space/nodes/BackgroundRemovalNode"),
  { ssr: false },
);
const ImageToPromptNode = dynamic(
  () => import("@/components/canvas-space/nodes/ImageToPromptNode"),
  { ssr: false },
);
const StickyNoteNode = dynamic(
  () => import("@/components/canvas-space/nodes/StickyNoteNode"),
  { ssr: false },
);
const CanvasQuickStartOverlay = dynamic(
  () => import("@/components/canvas-space/CanvasQuickStartOverlay"),
  { ssr: false },
);
const CanvasSaveDialog = dynamic(
  () => import("@/components/canvas-space/CanvasSaveDialog"),
  { ssr: false },
);
const CanvasCommandPalette = dynamic(
  () => import("@/components/canvas-space/CanvasCommandPalette"),
  { ssr: false },
);
const ChangelogModal = dynamic(
  () => import("@/components/layout/ChangelogModal"),
  { ssr: false },
);

const nodeTypes = {
  imageAsset: UploadedImageNode,
  image: ImageNode,
  text: TextNode,
  promptGenerator: PromptGeneratorNode,
  imageEdit: ImageEditNode,
  imageTools: ImageToolsNode,
  imageUpscale: ImageUpscaleNode,
  backgroundRemoval: BackgroundRemovalNode,
  imageToPrompt: ImageToPromptNode,
  stickyNote: StickyNoteNode,
  imageFrame: ImageFrameNode,
};

const edgeTypes = {
  custom: CustomEdge,
};

export default function CanvasArea({
  storageKey,
}: {
  storageKey: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [nodes, setNodes] = useState<Node[]>(() => createInitialNodes());
  const [edges, setEdges] = useState<Edge[]>([]);
  const [initialViewport] = useState(() => DEFAULT_VIEWPORT);
  const [groups, setGroups] = useState<CanvasGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [viewportVersion, setViewportVersion] = useState(0);
  const [selectionVisualVersion, setSelectionVisualVersion] = useState(0);
  const [groupMembershipLock, setGroupMembershipLock] =
    useState<NodeGroupMembership | null>(null);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  const runtime = useCanvasRuntime();
  const { activeTool, setActiveTool } = useEditorTool();
  const {
    getPropertiesNodeId,
    setPropertiesNodeId,
    setCanvasGroupMembershipHandlers,
    setStackThumbnailDragHandlers,
    setUndoRedoFunctions,
  } = useEditorActions();
  const {
    getNodes,
    getEdges,
    getViewport,
    screenToFlowPosition,
    setViewport,
    zoomIn,
    zoomOut,
    zoomTo,
  } = useReactFlow();

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    show: boolean;
    connectingInfo?: {
      nodeId: string;
      handleId: string | null;
      handleType: "source" | "target";
    } | null;
  }>({ x: 0, y: 0, show: false, connectingInfo: null });

  const groupsRef = useRef<CanvasGroup[]>(groups);
  groupsRef.current = groups;
  const isCanvasNodeDraggingRef = useRef(false);
  const canvasRootRef = useRef<HTMLDivElement | null>(null);
  const groupMembershipRef = useRef<NodeGroupMembership>({});
  const activeGroupMembersRef = useRef<{
    groupId: string;
    memberNodeIds: Set<string>;
  } | null>(null);
  const connectingNodeId = useRef<string | null>(null);
  const connectingHandleId = useRef<string | null>(null);
  const connectingHandleType = useRef<"source" | "target" | null>(null);

  const {
    historyCounter,
    cloneGroups,
    clearHistory,
    takeSnapshot,
    undo,
    redo,
  } = useCanvasHistoryStack({
    getNodes,
    getEdges,
    groups,
    groupsRef,
    setNodes,
    setEdges,
    setGroups,
    setSelectedGroupId,
    setUndoRedoFunctions,
  });

  const {
    isLocalStateReady,
    isLoadingCloudAsset,
    cloudAsset,
    projectName,
    saveName,
    setSaveName,
    isSaveDialogOpen,
    setIsSaveDialogOpen,
    isRenamingCanvasAsset,
    isSavingCloudAsset,
    isExportingCanvas,
    isLeavingCanvas,
    localDraftStatus,
    localDraftStatusLabel,
    localDraftSavedTime,
    blobLeaseScopeRef,
    openSaveDialog,
    handleReturnToCanvasHome,
    renameCanvasProject,
    saveCanvasAsset,
    handleExportCanvas,
  } = useCanvasPersistenceAndSync({
    storageKey,
    router,
    searchParams,
    nodes,
    edges,
    groups,
    groupsRef,
    viewportVersion,
    isCanvasNodeDraggingRef,
    getNodes,
    getEdges,
    getViewport,
    setViewport,
    setNodes,
    setEdges,
    setGroups,
    setSelectedGroupId,
    setPropertiesNodeId,
    cloneGroups,
    clearHistory,
  });

  const resolvedGroupMembership = useMemo(
    () =>
      groupMembershipLock ??
      resolveCanvasGroupMembership({
        nodes,
        groups,
        previousMembership: groupMembershipRef.current,
      }),
    [groupMembershipLock, groups, nodes],
  );
  const groupMembership = groupMembershipLock ?? resolvedGroupMembership;

  useEffect(() => {
    groupMembershipRef.current = groupMembership;
  }, [groupMembership]);

  const lockCanvasGroupMembership = useCallback(() => {
    const lockedMembership = { ...groupMembershipRef.current };
    groupMembershipRef.current = lockedMembership;
    setGroupMembershipLock(lockedMembership);
  }, []);

  const releaseCanvasGroupMembership = useCallback(() => {
    setGroupMembershipLock(null);
  }, []);

  useEffect(() => {
    setCanvasGroupMembershipHandlers({
      lockCanvasGroupMembership,
      releaseCanvasGroupMembership,
    });
  }, [
    lockCanvasGroupMembership,
    releaseCanvasGroupMembership,
    setCanvasGroupMembershipHandlers,
  ]);

  useEffect(() => {
    if (!isCanvasVisualQaBridgeEnabled(searchParams)) {
      return;
    }

    return installCanvasVisualQaBridge({
      getNodes,
      setNodes,
      setEdges,
      setPropertiesNodeId,
    });
  }, [getNodes, searchParams, setEdges, setNodes, setPropertiesNodeId]);

  const selectedNodes = useStore(
    (state) =>
      Array.from(state.nodeLookup.values()).filter((node) =>
        Boolean(node.selected),
      ),
    areSelectedCanvasNodesEqual,
  );
  const selectedNodeIds = useMemo(
    () => selectedNodes.map((node) => node.id),
    [selectedNodes],
  );
  const selectedNodeGroupIds = useMemo(
    () =>
      Array.from(
        new Set(
          selectedNodes
            .map((node) => groupMembership[node.id])
            .filter((groupId): groupId is string => Boolean(groupId)),
        ),
      ),
    [groupMembership, selectedNodes],
  );
  const selectedGroup = selectedGroupId
    ? (groups.find((group) => group.id === selectedGroupId) ?? null)
    : null;

  const { selectedNodeBounds } = useCanvasMultiSelectionVisualBounds({
    canvasRootRef,
    selectedNodes,
    selectedNodeIds,
    selectionVisualVersion,
    viewportVersion,
    isCanvasNodeDraggingRef,
    screenToFlowPosition,
  });
  const selectedGroupToolbarBounds = selectedGroup?.bounds ?? null;
  const multiSelectionToolbarBounds = selectedNodeBounds;

  useLayoutEffect(() => {
    if (!isCanvasVisualQaBridgeEnabled(searchParams)) {
      return;
    }

    window.__canvasProfilerQa?.recordCommitSnapshot({
      nodeCount: nodes.length,
      edgeCount: edges.length,
      groupCount: groups.length,
      selectedNodeCount: selectedNodes.length,
      selectedEdgeCount: edges.filter((edge) => edge.selected).length,
      selectedGroupId,
      propertiesNodeId: getPropertiesNodeId(),
      viewportVersion,
      historyCounter,
    });
  });

  const deleteSelectedCanvasElements = useCallback(() => {
    if (selectedGroupId) {
      const targetGroup = groups.find((group) => group.id === selectedGroupId);
      if (!targetGroup) {
        return false;
      }

      const memberNodeIds = new Set(
        Object.entries(groupMembershipRef.current)
          .filter(([, groupId]) => groupId === selectedGroupId)
          .map(([nodeId]) => nodeId),
      );

      takeSnapshot();
      setGroups((currentGroups) =>
        currentGroups.filter((group) => group.id !== selectedGroupId),
      );
      setNodes((currentNodes) =>
        currentNodes.filter((node) => !memberNodeIds.has(node.id)),
      );
      setEdges((currentEdges) =>
        currentEdges.filter(
          (edge) =>
            !memberNodeIds.has(edge.source) && !memberNodeIds.has(edge.target),
        ),
      );
      setSelectedGroupId(null);
      setPropertiesNodeId(null);
      return true;
    }

    const selectedNodeIdsList = getNodes()
      .filter((node) => node.selected)
      .map((node) => node.id);
    const selectedEdgeIds = getEdges()
      .filter((edge) => edge.selected)
      .map((edge) => edge.id);

    if (selectedNodeIdsList.length === 0 && selectedEdgeIds.length === 0) {
      return false;
    }

    const selectedNodeIdSet = new Set(selectedNodeIdsList);
    const selectedEdgeIdSet = new Set(selectedEdgeIds);
    takeSnapshot();
    if (selectedNodeIdSet.size > 0) {
      setNodes((currentNodes) =>
        currentNodes.filter((node) => !selectedNodeIdSet.has(node.id)),
      );
      setGroups((currentGroups) =>
        currentGroups.map((group) =>
          Array.isArray(group.nodeIds)
            ? {
                ...group,
                nodeIds: group.nodeIds.filter(
                  (memberId) => !selectedNodeIdSet.has(memberId),
                ),
              }
            : group,
        ),
      );
    }
    setEdges((currentEdges) =>
      currentEdges.filter(
        (edge) =>
          !selectedEdgeIdSet.has(edge.id) &&
          !selectedNodeIdSet.has(edge.source) &&
          !selectedNodeIdSet.has(edge.target),
      ),
    );
    const activePropsNodeId = getPropertiesNodeId();
    if (activePropsNodeId && selectedNodeIdSet.has(activePropsNodeId)) {
      setPropertiesNodeId(null);
    }

    return true;
  }, [
    getEdges,
    getNodes,
    getPropertiesNodeId,
    groups,
    selectedGroupId,
    setEdges,
    setGroups,
    setNodes,
    setPropertiesNodeId,
    takeSnapshot,
  ]);

  const clearCanvasSelections = useCallback(() => {
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.selected ? { ...node, selected: false } : node,
      ),
    );
    setEdges((currentEdges) =>
      currentEdges.map((edge) =>
        edge.selected ? { ...edge, selected: false } : edge,
      ),
    );
    setSelectedGroupId(null);
  }, [setEdges, setNodes]);

  const clearNodeSelections = useCallback(() => {
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.selected ? { ...node, selected: false } : node,
      ),
    );
  }, [setNodes]);

  const createGroupFromSelection = useCallback(() => {
    if (selectedNodes.length < 2) {
      return;
    }

    const bounds = measureCanvasNodesBounds(selectedNodes);
    if (!bounds) {
      toast.error("无法从当前选择计算分组范围。");
      return;
    }

    const now = new Date().toISOString();
    const groupId = `canvas-group-${Date.now()}`;
    const memberIds = selectedNodes.map((node) => node.id);
    const memberIdSet = new Set(memberIds);
    const nextGroup: CanvasGroup = {
      id: groupId,
      name: `分组 ${groups.length + 1}`,
      nodeIds: memberIds,
      bounds: expandCanvasGroupBounds(bounds, 32),
      color: "indigo",
      createdAt: now,
    };

    takeSnapshot();
    groupMembershipRef.current = pinCanvasGroupMembership({
      membership: groupMembershipRef.current,
      nodeIds: memberIds,
      groupId,
    });
    setGroups((currentGroups) => [
      ...currentGroups.map((existing) =>
        Array.isArray(existing.nodeIds)
          ? {
              ...existing,
              nodeIds: existing.nodeIds.filter((id) => !memberIdSet.has(id)),
            }
          : existing,
      ),
      nextGroup,
    ]);
    clearNodeSelections();
    setSelectedGroupId(groupId);
    setPropertiesNodeId(null);
  }, [
    clearNodeSelections,
    groups.length,
    selectedNodes,
    setPropertiesNodeId,
    takeSnapshot,
  ]);

  const {
    ungroupGroup,
    changeGroupColor,
    renameGroup,
    getGroupMemberIdSet,
    moveGroupByDelta,
    resizeGroupBounds,
    onGroupInteractionStart,
    getGroupMemberNodes,
  } = useCanvasGroupEditing({
    getNodes,
    setNodes,
    setGroups,
    setSelectedGroupId,
    setPropertiesNodeId,
    groupMembershipRef,
    activeGroupMembersRef,
    takeSnapshot,
    lockCanvasGroupMembership,
  });

  const {
    duplicateDragRef,
    duplicateDragPreviewNodeIdSet,
    duplicateDragOriginGhost,
    evaluateDuplicateNodeCount,
    beginCanvasDuplicateDrag,
    finishCanvasDuplicateDrag,
    getNodeDuplicateDragTarget,
    duplicateSelection,
  } = useCanvasDuplication({
    groups,
    selectedGroup,
    selectedGroupId,
    selectedNodes,
    groupMembershipRef,
    getNodes,
    getEdges,
    getGroupMemberNodes,
    setNodes,
    setEdges,
    setGroups,
    setSelectedGroupId,
    setPropertiesNodeId,
    takeSnapshot,
    lockCanvasGroupMembership,
  });

  const onGroupMoveStart = useCallback(
    (groupId: string, isDuplicateDrag: boolean) => {
      const memberNodeIds = getGroupMemberIdSet(groupId);
      activeGroupMembersRef.current = {
        groupId,
        memberNodeIds,
      };

      if (isDuplicateDrag) {
        const targetGroup =
          groups.find((group) => group.id === groupId) ?? null;
        const targetNodes = getNodes().filter((node) =>
          memberNodeIds.has(node.id),
        );

        if (
          targetGroup &&
          beginCanvasDuplicateDrag({ targetNodes, targetGroup })
        ) {
          return;
        }
      }

      takeSnapshot();
      lockCanvasGroupMembership();
    },
    [
      beginCanvasDuplicateDrag,
      getGroupMemberIdSet,
      getNodes,
      groups,
      lockCanvasGroupMembership,
      takeSnapshot,
    ],
  );

  const onGroupInteractionEnd = useCallback(() => {
    finishCanvasDuplicateDrag();
    activeGroupMembersRef.current = null;
    releaseCanvasGroupMembership();
  }, [finishCanvasDuplicateDrag, releaseCanvasGroupMembership]);

  const {
    batchRunState,
    runSelection,
    runAllNodes,
    stopActiveRun,
  } = useCanvasNodeSequenceRunner({
    getEdges,
    getNodes,
    selectedGroupId,
    selectedNodes,
    getGroupMemberNodes,
  });

  const handleAutoLayout = useCallback(() => {
    const currentNodes = getNodes();
    if (currentNodes.length === 0) {
      toast.info("画布暂无可整理的节点。");
      return;
    }
    const nextPositions = computeCanvasAutoLayout({
      nodes: currentNodes,
      edges: getEdges(),
    });
    takeSnapshot();
    const layoutedNodes = currentNodes.map((node) => {
      const nextPos = nextPositions.get(node.id);
      return nextPos ? { ...node, position: nextPos } : node;
    });
    setNodes(layoutedNodes);
    setSelectionVisualVersion((value) => value + 1);
    toast.success("已按拓扑结构自动整理画布布局。");
  }, [getEdges, getNodes, setNodes, takeSnapshot]);

  const handleQuickAddNode = useCallback(
    (type: CanvasNodeMenuType) => {
      const existing = getNodes();
      const size = getCanvasNodeSize(type);
      const jitter = (existing.length % 5) * 28;
      const center = screenToFlowPosition({
        x: (typeof window !== "undefined" ? window.innerWidth : 1280) / 2 + jitter,
        y: (typeof window !== "undefined" ? window.innerHeight : 800) / 2 + jitter,
      });
      const menuItem = getCanvasNodeMenuItem(type);
      const nextNode: Node = {
        id: `${type}-${Date.now()}`,
        type,
        selected: true,
        position: {
          x: Math.round(center.x - size.width / 2),
          y: Math.round(center.y - size.height / 2),
        },
        data: {
          ...(type === "image" ? { type: "image", sourceMode: "generate" } : {}),
          ...(type === "imageAsset" ? { type: "imageAsset" } : {}),
          ...(type === "stickyNote" ? { noteColor: "amber", text: "" } : {}),
          label: menuItem?.label || type,
          prompt: "",
        },
      };
      takeSnapshot();
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        nextNode,
      ]);
      setSelectedGroupId(null);
    },
    [getNodes, screenToFlowPosition, setNodes, takeSnapshot],
  );

  const handleFocusNode = useCallback(
    (nodeId: string) => {
      const target = getNodes().find((item) => item.id === nodeId);
      if (!target) return;
      setNodes((current) =>
        current.map((item) => ({ ...item, selected: item.id === nodeId })),
      );
      setSelectedGroupId(null);
      const dims = getCanvasNodeSize(target.type ?? "");
      const width = target.measured?.width ?? dims.width;
      const height = target.measured?.height ?? dims.height;
      const rootRect = canvasRootRef.current?.getBoundingClientRect();
      const vw = rootRect?.width || (typeof window !== "undefined" ? window.innerWidth : 1280);
      const vh = rootRect?.height || (typeof window !== "undefined" ? window.innerHeight : 800);
      const targetZoom = 0.85;
      void setViewport(
        {
          x: vw / 2 - (target.position.x + width / 2) * targetZoom,
          y: vh / 2 - (target.position.y + height / 2) * targetZoom,
          zoom: targetZoom,
        },
        { duration: 280 },
      );
    },
    [getNodes, setNodes, setViewport],
  );

  const handleSelectAllNodes = useCallback(() => {
    setNodes((current) => current.map((item) => ({ ...item, selected: true })));
    setSelectedGroupId(null);
  }, [setNodes]);

  const alignSelection = useCallback(
    (mode: CanvasAlignmentMode) => {
      const selectedIdSet = new Set(selectedNodes.map((node) => node.id));
      if (selectedIdSet.size < 2) {
        return;
      }

      const currentNodes = getNodes();
      const alignedNodes = alignCanvasNodes(currentNodes, selectedIdSet, mode);
      if (alignedNodes === currentNodes) {
        return;
      }

      takeSnapshot();
      setNodes(alignedNodes);
      setSelectionVisualVersion((value) => value + 1);
    },
    [getNodes, selectedNodes, setNodes, takeSnapshot],
  );

  const distributeSelection = useCallback(
    (axis: CanvasDistributionAxis) => {
      const selectedIdSet = new Set(selectedNodes.map((node) => node.id));
      if (selectedIdSet.size < 3) {
        return;
      }

      const currentNodes = getNodes();
      const distributedNodes = distributeCanvasNodes(
        currentNodes,
        selectedIdSet,
        axis,
      );
      if (distributedNodes === currentNodes) {
        return;
      }

      takeSnapshot();
      setNodes(distributedNodes);
      setSelectionVisualVersion((value) => value + 1);
    },
    [getNodes, selectedNodes, setNodes, takeSnapshot],
  );

  const fitCanvasToAllNodes = useCallback(
    (targetNodesArg?: Node[]) => {
      const candidateNodes = targetNodesArg ?? getNodes();
      const bounds = measureCanvasNodesBounds(candidateNodes);
      if (!bounds || typeof window === "undefined") {
        return;
      }

      const rootRect = canvasRootRef.current?.getBoundingClientRect();
      const viewportSize = {
        width: rootRect?.width || window.innerWidth,
        height: rootRect?.height || window.innerHeight,
      };
      const strategy = getCanvasFitViewStrategy(viewportSize);
      const nextViewport = getCanvasFitViewViewport({
        bounds: {
          minX: bounds.x,
          minY: bounds.y,
          maxX: bounds.x + bounds.width,
          maxY: bounds.y + bounds.height,
        },
        viewport: viewportSize,
        strategy,
      });
      void setViewport(nextViewport, { duration: 240 });
    },
    [getNodes, setViewport],
  );

  const handleApplyStarterTemplate = useCallback(
    (templateId: CanvasStarterTemplateId) => {
      const starter = buildCanvasStarterTemplateGraph(templateId);
      const starterNodes = hydrateCanvasRuntimeNodesSizeHints(starter.nodes);

      takeSnapshot();
      unstable_batchedUpdates(() => {
        if (saveName === DEFAULT_CANVAS_PROJECT_NAME) {
          setSaveName(starter.name);
        }
        setNodes(starterNodes);
        setEdges(starter.edges);
        setGroups(starter.groups);
        setSelectedGroupId(null);
        setPropertiesNodeId(null);
      });
      toast.success(`已载入「${starter.name}」模板`);
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          fitCanvasToAllNodes(starterNodes);
        }, 60);
      }
    },
    [
      fitCanvasToAllNodes,
      saveName,
      setEdges,
      setGroups,
      setNodes,
      setPropertiesNodeId,
      setSaveName,
      takeSnapshot,
    ],
  );

  const closeContextMenuState = useCallback(() => {
    setContextMenu((currentMenu) => ({ ...currentMenu, show: false }));
  }, []);

  const {
    copySelectedCanvasNodes,
    scheduleNodePasteFallback,
    handleDragOver,
    handleDrop,
  } = useCanvasClipboardAndImports({
    getNodes,
    getEdges,
    setNodes,
    setEdges,
    setSelectedGroupId,
    setActiveTool,
    setPropertiesNodeId,
    closeContextMenuState,
    screenToFlowPosition,
    takeSnapshot,
    evaluateDuplicateNodeCount,
    blobLeaseScopeRef,
  });

  const handleFocusSelectedNodes = useCallback(() => {
    const selected = getNodes().filter((node) => node.selected);
    if (selected.length > 0) {
      fitCanvasToAllNodes(selected);
    } else {
      fitCanvasToAllNodes();
    }
  }, [fitCanvasToAllNodes, getNodes]);

  const { isSpacePressed } = useCanvasGlobalShortcuts({
    undo,
    redo,
    duplicateSelection,
    fitCanvasToAllNodes,
    focusSelectedNodes: handleFocusSelectedNodes,
    selectAllNodes: handleSelectAllNodes,
    createGroupFromSelection,
    runSelectionOrAll: () => {
      void runSelection();
    },
    openCommandPalette: () => setIsCommandPaletteOpen((prev) => !prev),
    toggleShortcutsHelp: () => setIsShortcutsOpen((prev) => !prev),
    copySelectedCanvasNodes,
    scheduleNodePasteFallback,
    deleteSelectedCanvasElements,
    setActiveTool,
    zoomIn,
    zoomOut,
    zoomTo,
  });

  const {
    imageStackDropPreview,
    clearImageStackDropPreview,
    queueImageStackDropPreview,
    absorbImageNodeIntoStack,
  } = useCanvasStackInteractions({
    getNodes,
    setNodes,
    setEdges,
    setSelectedGroupId,
    setPropertiesNodeId,
    screenToFlowPosition,
    takeSnapshot,
    setStackThumbnailDragHandlers,
  });

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const dimensionGeometrySamples = isCanvasVisualQaBridgeEnabled(
        searchParams,
      )
        ? collectCanvasNodeDimensionGeometrySamples({
            changes,
            nodes: getNodes(),
            rootElement: canvasRootRef.current,
          })
        : "";

      window.__canvasProfilerQa?.recordScenarioEvent({
        name: "nodes-change",
        details: {
          ...summarizeCanvasReactFlowChanges(changes),
          ...(dimensionGeometrySamples ? { dimensionGeometrySamples } : {}),
        },
      });

      const isImportantChange = changes.some(
        (c) => c.type === "add" || c.type === "remove",
      );
      if (isImportantChange) {
        takeSnapshot();
      }
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [getNodes, searchParams, takeSnapshot],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      window.__canvasProfilerQa?.recordScenarioEvent({
        name: "edges-change",
        details: summarizeCanvasReactFlowChanges(changes),
      });

      const isImportantChange = changes.some(
        (c) => c.type === "add" || c.type === "remove",
      );
      if (isImportantChange) {
        takeSnapshot();
      }
      setEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [takeSnapshot],
  );

  const onNodeDragStart = useCallback(
    (event: React.MouseEvent | MouseEvent | TouchEvent, draggedNode: Node) => {
      isCanvasNodeDraggingRef.current = true;
      clearImageStackDropPreview();

      if ("altKey" in event && event.altKey) {
        const target = getNodeDuplicateDragTarget(draggedNode);
        if (beginCanvasDuplicateDrag(target)) {
          return;
        }
      }

      takeSnapshot();
      lockCanvasGroupMembership();
    },
    [
      beginCanvasDuplicateDrag,
      clearImageStackDropPreview,
      getNodeDuplicateDragTarget,
      lockCanvasGroupMembership,
      takeSnapshot,
    ],
  );

  const onNodeDrag = useCallback(
    (_event: React.MouseEvent | MouseEvent | TouchEvent, draggedNode: Node) => {
      if (
        duplicateDragRef.current ||
        !isStackableCanvasImageNode(draggedNode)
      ) {
        return;
      }

      queueImageStackDropPreview(draggedNode);
    },
    [duplicateDragRef, queueImageStackDropPreview],
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent | MouseEvent | TouchEvent, draggedNode: Node) => {
      isCanvasNodeDraggingRef.current = false;
      clearImageStackDropPreview();
      if (finishCanvasDuplicateDrag()) {
        releaseCanvasGroupMembership();
        setSelectionVisualVersion((value) => value + 1);
        return;
      }

      absorbImageNodeIntoStack(draggedNode);
      setGroups((currentGroups) =>
        reconcileExplicitGroupMembershipOnNodeDrop({
          groups: currentGroups,
          node: draggedNode,
        }),
      );
      releaseCanvasGroupMembership();
      setSelectionVisualVersion((value) => value + 1);
    },
    [
      absorbImageNodeIntoStack,
      clearImageStackDropPreview,
      finishCanvasDuplicateDrag,
      releaseCanvasGroupMembership,
    ],
  );

  const onSelectionDragStart = useCallback(
    (event: React.MouseEvent, targetNodes: Node[] = []) => {
      isCanvasNodeDraggingRef.current = true;
      if (event.altKey && targetNodes.length > 0) {
        if (beginCanvasDuplicateDrag({ targetNodes, targetGroup: null })) {
          return;
        }
      }

      takeSnapshot();
      lockCanvasGroupMembership();
    },
    [beginCanvasDuplicateDrag, lockCanvasGroupMembership, takeSnapshot],
  );

  const onSelectionDragStop = useCallback(() => {
    isCanvasNodeDraggingRef.current = false;
    setSelectionVisualVersion((value) => value + 1);

    if (finishCanvasDuplicateDrag()) {
      releaseCanvasGroupMembership();
      return;
    }

    releaseCanvasGroupMembership();
  }, [finishCanvasDuplicateDrag, releaseCanvasGroupMembership]);

  const onMoveEnd = useCallback(() => {
    setViewportVersion((value) => value + 1);
  }, []);

  const handleMiddleMousePanEnd = useCallback(() => {
    setViewportVersion((value) => value + 1);
  }, []);

  const { handleSelectionMiddleMousePanStart } = useCanvasMiddleMousePan({
    getViewport,
    setViewport,
    onPanEnd: handleMiddleMousePanEnd,
  });

  const onSelectionChange = useCallback(
    ({
      nodes: nextSelectedNodes,
      edges: nextSelectedEdges,
    }: {
      nodes: Node[];
      edges: Edge[];
    }) => {
      if (nextSelectedNodes.length === 0 && nextSelectedEdges.length === 0) {
        return;
      }

      setSelectionVisualVersion((value) => value + 1);

      if (nextSelectedNodes.length > 0 || nextSelectedEdges.length > 0) {
        setSelectedGroupId(null);
      }

      const currentPropertiesNodeId = getPropertiesNodeId();
      if (!currentPropertiesNodeId) {
        return;
      }

      const hasAnotherSelectedNode = nextSelectedNodes.some(
        (node) => node.id !== currentPropertiesNodeId,
      );

      if (hasAnotherSelectedNode) {
        setPropertiesNodeId(null);
      }
    },
    [getPropertiesNodeId, setPropertiesNodeId],
  );

  const isValidConnection = useCallback(
    (connection: Connection | Edge) => {
      if (
        !connection.source ||
        !connection.target ||
        connection.source === connection.target
      ) {
        return false;
      }

      const sourceNode = getNodes().find(
        (node) => node.id === connection.source,
      );
      const targetNode = getNodes().find(
        (node) => node.id === connection.target,
      );
      if (!sourceNode || !targetNode) {
        return false;
      }

      if (
        !isCanvasConnectionAllowed({
          sourceNodeType: sourceNode.type,
          sourceHandleId: connection.sourceHandle ?? null,
          targetNodeType: targetNode.type,
          targetHandleId: connection.targetHandle ?? null,
        })
      ) {
        return false;
      }

      return !wouldCreateCanvasConnectionCycle({
        edges: getEdges(),
        source: connection.source,
        target: connection.target,
      });
    },
    [getEdges, getNodes],
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (!isValidConnection(params)) {
        toast.error("这两个端口类型不能连接。");
        return;
      }

      takeSnapshot();
      setEdges((eds) => addEdge({ ...params, type: "custom" }, eds));
    },
    [isValidConnection, setEdges, takeSnapshot],
  );

  const onConnectStart = useCallback(
    (
      _event: MouseEvent | TouchEvent,
      {
        nodeId,
        handleId,
        handleType,
      }: {
        nodeId: string | null;
        handleId: string | null;
        handleType: "source" | "target" | null;
      },
    ) => {
      connectingNodeId.current = nodeId;
      connectingHandleId.current = handleId;
      connectingHandleType.current = handleType;
    },
    [],
  );

  const onConnectEnd = useCallback((event: MouseEvent | TouchEvent) => {
    const targetIsPane = (event.target as HTMLElement).classList.contains(
      "react-flow__pane",
    );

    if (targetIsPane && connectingNodeId.current) {
      const dropPoint = getConnectionEndClientPoint(event);

      setContextMenu({
        x: dropPoint.x,
        y: dropPoint.y,
        show: true,
        connectingInfo: {
          nodeId: connectingNodeId.current,
          handleId: connectingHandleId.current,
          handleType: connectingHandleType.current as "source" | "target",
        },
      });
    }
  }, []);

  const onPaneContextMenu = useCallback(
    (event: MouseEvent | React.MouseEvent<Element, MouseEvent>) => {
      event.preventDefault();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        show: true,
      });
    },
    [],
  );

  const closeContextMenu = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, show: false }));
    setSelectedGroupId(null);
  }, []);

  const handlePaneClick = useCallback(() => {
    closeContextMenu();
    clearCanvasSelections();
  }, [clearCanvasSelections, closeContextMenu]);

  const handlePaneDoubleClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (!target || !target.classList.contains("react-flow__pane")) {
        return;
      }
      event.preventDefault();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        show: true,
        connectingInfo: null,
      });
    },
    [],
  );

  const isHand = activeTool === "hand" || isSpacePressed;
  const isPointer = activeTool === "pointer" && !isSpacePressed;
  const renderedNodes = useMemo(() => {
    const hasOriginGhosts = Boolean(duplicateDragOriginGhost?.nodes.length);
    const hasDuplicatePreview = duplicateDragPreviewNodeIdSet.size > 0;
    const hasStackDropPreview = Boolean(imageStackDropPreview);

    if (!hasOriginGhosts && !hasDuplicatePreview && !hasStackDropPreview) {
      return nodes;
    }

    const originGhostNodes =
      duplicateDragOriginGhost?.nodes.map(
        (node): Node => ({
          ...node,
          id: `duplicate-origin-ghost-${node.id}`,
          selected: false,
          draggable: false,
          selectable: false,
          connectable: false,
          deletable: false,
          focusable: false,
          style: {
            ...node.style,
            opacity: 0.72,
            pointerEvents: "none" as const,
            filter: "saturate(0.65)",
          },
        }),
      ) ?? [];

    const visibleNodes = nodes.map((node) => {
      const applyDuplicateDragPreview = (nextNode: Node) =>
        duplicateDragPreviewNodeIdSet.has(nextNode.id)
          ? {
              ...nextNode,
              style: {
                ...nextNode.style,
                opacity: 0.45,
              },
            }
          : nextNode;

      if (imageStackDropPreview?.targetNodeId === node.id) {
        return applyDuplicateDragPreview({
          ...node,
          data: {
            ...node.data,
            stackDropPreview: imageStackDropPreview.armed
              ? "armed"
              : "candidate",
          },
        });
      }

      if (imageStackDropPreview?.sourceNodeId === node.id) {
        return applyDuplicateDragPreview({
          ...node,
          data: {
            ...node.data,
            isStackDropSource: true,
          },
        });
      }

      return applyDuplicateDragPreview(node);
    });

    return hasOriginGhosts
      ? [...originGhostNodes, ...visibleNodes]
      : visibleNodes;
  }, [
    duplicateDragOriginGhost,
    duplicateDragPreviewNodeIdSet,
    imageStackDropPreview,
    nodes,
  ]);

  return (
    <div
      ref={canvasRootRef}
      className={
        isSpacePressed
          ? "absolute inset-0 cursor-grab bg-transparent active:cursor-grabbing"
          : "absolute inset-0 bg-transparent"
      }
      data-canvas-tool={isHand ? "hand" : activeTool}
      onMouseDownCapture={handleSelectionMiddleMousePanStart}
      onDoubleClick={handlePaneDoubleClick}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isLocalStateReady &&
      !isLoadingCloudAsset &&
      nodes.length === 0 &&
      edges.length === 0 ? (
        <CanvasQuickStartOverlay
          onOpenNodeMenu={(point) =>
            setContextMenu({
              x: point.x,
              y: point.y,
              show: true,
              connectingInfo: null,
            })
          }
          onSelectTemplate={handleApplyStarterTemplate}
        />
      ) : null}

      <CanvasProjectTitle
        leading={
          <button
            type="button"
            aria-label="Aix画布，返回画板主页"
            title="Aix画布 · 返回画板主页"
            disabled={isLeavingCanvas || isLoadingCloudAsset}
            onClick={() => void handleReturnToCanvasHome()}
            className="flex h-9 w-9 items-center justify-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/78 text-zinc-200 shadow-lg shadow-black/15 backdrop-blur-md transition-[background-color,color,border-color,box-shadow] hover:border-zinc-700 hover:bg-zinc-900/88 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:pl-2 sm:pr-2.5"
          >
            {isLeavingCanvas ? (
              <Loader2 className="h-4 w-4 animate-spin text-zinc-300" />
            ) : (
              <AixCanvasMark size={20} />
            )}
            <AixCanvasWordmark
              className="hidden text-[13px] leading-none sm:inline-flex"
              suffixClassName="text-zinc-400"
            />
          </button>
        }
        name={projectName}
        isSaving={isRenamingCanvasAsset}
        onCommit={renameCanvasProject}
      />

      <CanvasStatusControls
        isLoadingCloudAsset={isLoadingCloudAsset}
        localDraftStatus={localDraftStatus}
        localDraftStatusLabel={localDraftStatusLabel}
        localDraftSavedTime={localDraftSavedTime}
        hasCloudAsset={Boolean(cloudAsset)}
        hasRunnableNodes={nodes.some((n) => n.type !== "stickyNote")}
        batchRunState={batchRunState}
        onRunAll={() => void runAllNodes()}
        onStopRun={stopActiveRun}
        onOpenChangelog={() => setIsChangelogOpen(true)}
        onOpenSaveDialog={openSaveDialog}
      />

      <CanvasCommandPalette
        open={isCommandPaletteOpen}
        nodes={nodes}
        showMiniMap={showMiniMap}
        onClose={() => setIsCommandPaletteOpen(false)}
        onAddNode={handleQuickAddNode}
        onFocusNode={handleFocusNode}
        onRunAll={() => void runAllNodes()}
        onAutoLayout={handleAutoLayout}
        onFitView={() => fitCanvasToAllNodes()}
        onToggleMiniMap={() => setShowMiniMap((prev) => !prev)}
        onOpenSettings={() => runtime.openProviderSettings()}
        onOpenChangelog={() => setIsChangelogOpen(true)}
        onOpenSaveDialog={openSaveDialog}
      />

      <ChangelogModal
        open={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
      />

      {isSaveDialogOpen ? (
        <CanvasSaveDialog
          name={saveName}
          nodeCount={nodes.length}
          edgeCount={edges.length}
          groupCount={groups.length}
          hasSavedProject={Boolean(cloudAsset)}
          isSavingProject={isSavingCloudAsset}
          isExporting={isExportingCanvas}
          defaultName={DEFAULT_CANVAS_PROJECT_NAME}
          onNameChange={setSaveName}
          onClose={() => setIsSaveDialogOpen(false)}
          onSave={() => void saveCanvasAsset(cloudAsset ? "update" : "create")}
          onSaveAsNew={() => void saveCanvasAsset("create")}
          onExportBundle={() => void handleExportCanvas("zip")}
          onExportLightweight={() => void handleExportCanvas("lightweight")}
        />
      ) : null}

      <ReactFlow
        nodes={renderedNodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onSelectionDragStart={onSelectionDragStart}
        onSelectionDragStop={onSelectionDragStop}
        onSelectionChange={onSelectionChange}
        onMoveEnd={onMoveEnd}
        onPaneContextMenu={onPaneContextMenu}
        onPaneClick={handlePaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionLineComponent={ConnectionLine}
        colorMode="dark"
        proOptions={{ hideAttribution: true }}
        minZoom={CANVAS_FLOW_MIN_ZOOM}
        maxZoom={CANVAS_FLOW_MAX_ZOOM}
        defaultViewport={initialViewport}
        // Tool configurations
        panOnDrag={isHand ? [0, 1] : [1]}
        selectionOnDrag={isPointer ? true : false}
        panOnScroll={true}
        zoomOnScroll={false}
        zoomOnPinch={true}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        nodesDraggable={!isHand}
        elementsSelectable={!isHand}
        selectionMode={SelectionMode.Partial}
      >
        <CanvasEdgeSelectionBridge
          rootRef={canvasRootRef}
          isPointerTool={isPointer}
        />
        <CanvasUserSelectionFrame />
        <Background
          color="#27272a"
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
        />
        {duplicateDragOriginGhost?.group ? (
          <ViewportPortal>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ zIndex: -1 }}
            >
              <div
                className="absolute rounded-[var(--radius-2xl)] border border-dashed"
                style={{
                  left: duplicateDragOriginGhost.group.bounds.x,
                  top: duplicateDragOriginGhost.group.bounds.y,
                  width: duplicateDragOriginGhost.group.bounds.width,
                  height: duplicateDragOriginGhost.group.bounds.height,
                  borderColor:
                    CANVAS_GROUP_COLORS[duplicateDragOriginGhost.group.color]
                      .borderSelected,
                  background:
                    CANVAS_GROUP_COLORS[duplicateDragOriginGhost.group.color]
                      .fill,
                  opacity: 0.72,
                }}
              />
            </div>
          </ViewportPortal>
        ) : null}
        <CanvasGroupLayer
          groups={groups}
          selectedGroupId={selectedGroupId}
          membership={groupMembership}
          onSelectGroup={(groupId) => {
            setSelectedGroupId(groupId);
            setPropertiesNodeId(null);
            clearNodeSelections();
          }}
          onMoveGroup={moveGroupByDelta}
          onResizeGroup={resizeGroupBounds}
          onRenameGroup={renameGroup}
          onMoveStart={onGroupMoveStart}
          onResizeStart={onGroupInteractionStart}
          onInteractionEnd={onGroupInteractionEnd}
          groupInteractionsDisabled={isHand}
        />
        {!selectedGroup && selectedNodes.length >= 2 && selectedNodeBounds ? (
          <CanvasMultiSelectionFrame bounds={selectedNodeBounds} />
        ) : null}
        {!selectedGroup &&
          selectedNodes.length >= 2 &&
          multiSelectionToolbarBounds && (
            <MultiSelectionToolbar
              bounds={multiSelectionToolbarBounds}
              selectedCount={selectedNodes.length}
              groupActionLabel={
                selectedNodeGroupIds.length === 1 ? "解除分组" : "创建分组"
              }
              groupActionDisabled={selectedNodeGroupIds.length > 1}
              onRun={() => {
                void runSelection();
              }}
              onGroupAction={
                selectedNodeGroupIds.length === 1
                  ? () => ungroupGroup(selectedNodeGroupIds[0])
                  : createGroupFromSelection
              }
              onAlign={alignSelection}
              onDistribute={distributeSelection}
              onDuplicate={() => {
                void duplicateSelection();
              }}
              onDelete={() => {
                void deleteSelectedCanvasElements();
              }}
            />
          )}
        {selectedGroup && selectedGroupToolbarBounds && (
          <GroupToolbar
            group={selectedGroup}
            bounds={selectedGroupToolbarBounds}
            onRun={() => {
              void runSelection();
            }}
            onUngroup={() => {
              ungroupGroup(selectedGroup.id);
            }}
            onDuplicate={() => {
              void duplicateSelection();
            }}
            onDelete={() => {
              void deleteSelectedCanvasElements();
            }}
            onChangeColor={(color) => {
              changeGroupColor(selectedGroup.id, color);
            }}
          />
        )}
        {showMiniMap ? (
          <MiniMap
            pannable
            zoomable
            position="bottom-left"
            bgColor="#121215"
            maskColor="rgba(9, 9, 11, 0.72)"
            nodeColor={(node) => {
              if (node.type === "stickyNote") return "#f59e0b";
              if (node.type === "image" || node.type === "imageEdit") return "#818cf8";
              if (node.type === "imageUpscale" || node.type === "backgroundRemoval") return "#34d399";
              if (node.type === "text" || node.type === "promptGenerator") return "#a1a1aa";
              return "#52525b";
            }}
            className="!bottom-6 !left-4 !m-0 !rounded-xl !border !border-white/[0.1] !shadow-2xl !shadow-black/50"
          />
        ) : null}
        <ViewportToolbar
          showMiniMap={showMiniMap}
          onToggleMiniMap={() => setShowMiniMap((prev) => !prev)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onAutoLayout={handleAutoLayout}
          isShortcutsOpen={isShortcutsOpen}
          onShortcutsOpenChange={setIsShortcutsOpen}
        />
      </ReactFlow>
      {contextMenu.show && (
        <CanvasContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={closeContextMenu}
          connectingInfo={contextMenu.connectingInfo}
        />
      )}
    </div>
  );
}
