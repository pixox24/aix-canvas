"use client";

import { useCallback } from "react";
import { useStore } from "@xyflow/react";

export function useCanvasNodeToolbarVisibility(selected: boolean) {
  const selector = useCallback(
    (state: { nodes: Array<{ selected?: boolean }> }) => {
      if (!selected) {
        return false;
      }

      let selectedCount = 0;
      for (const node of state.nodes) {
        if (node.selected) {
          selectedCount += 1;
          if (selectedCount > 1) {
            return false;
          }
        }
      }

      return selectedCount === 1;
    },
    [selected]
  );

  return useStore(selector);
}
