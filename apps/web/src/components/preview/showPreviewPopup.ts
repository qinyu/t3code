import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

import { browserMiniPlayerSource, usePreviewMiniPlayerStore } from "~/previewMiniPlayerStore";
import { whenPreviewTabKnown } from "~/previewStateStore";
import { rightPanelHostRef, startPanelOpen, useRightPanelStore } from "~/rightPanelStore";

export function showPreviewPopup(
  threadRef: ScopedThreadRef,
  popupTabId: string,
  from: "panel" | "floating",
): void {
  const openPanel = startPanelOpen();
  whenPreviewTabKnown(threadRef, popupTabId, () => {
    if (from === "floating") {
      usePreviewMiniPlayerStore.getState().open(threadRef, browserMiniPlayerSource(popupTabId));
    } else {
      openPanel(() => useRightPanelStore.getState().openBrowser(threadRef, popupTabId));
    }
  });
}

/** A link click refreshes an open browser float; otherwise it opens the sidebar preview. */
export function revealClickedPreviewTab(threadRef: ScopedThreadRef, tabId: string): void {
  const hostRef = rightPanelHostRef(threadRef);
  const floating =
    usePreviewMiniPlayerStore.getState().byThreadKey[scopedThreadKey(hostRef)]?.source;
  if (floating?.kind === "browser") {
    usePreviewMiniPlayerStore.getState().open(hostRef, browserMiniPlayerSource(tabId));
    return;
  }
  useRightPanelStore.getState().openBrowser(hostRef, tabId);
}
