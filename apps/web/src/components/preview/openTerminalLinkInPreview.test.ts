import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { PreviewSessionSnapshot } from "@t3tools/contracts/preview";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import * as browserDefaults from "~/browser/browserDefaults";
import * as previewRuntime from "~/browser/previewRuntime";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { browserMiniPlayerSource, usePreviewMiniPlayerStore } from "~/previewMiniPlayerStore";
import { resetPreviewStateForTests } from "~/previewStateStore";
import {
  selectActiveRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "~/rightPanelStore";

import { openTerminalLinkInPreview } from "./openTerminalLinkInPreview";

const threadRef = {
  environmentId: "local" as ScopedThreadRef["environmentId"],
  threadId: "thread-1" as ScopedThreadRef["threadId"],
};

const snapshot: PreviewSessionSnapshot = {
  threadId: threadRef.threadId,
  tabId: "tab-1",
  navStatus: {
    _tag: "Loading",
    url: "https://t3.chat/",
    title: "",
  },
  canGoBack: false,
  canGoForward: false,
  updatedAt: "2026-06-11T23:00:00.000Z",
};

beforeEach(() => {
  resetPreviewStateForTests();
  useRightPanelStore.setState({ byThreadKey: {}, threadPanelVisibilityByThreadKey: {} });
  usePreviewMiniPlayerStore.setState({ byThreadKey: {} });
  __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, browserLinkTarget: "app" });
  vi.spyOn(previewRuntime, "isPreviewAvailableFor").mockReturnValue(true);
  vi.spyOn(browserDefaults, "resolveBrowserDefaults").mockResolvedValue(
    browserDefaults.getBrowserDefaults(),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("openTerminalLinkInPreview", () => {
  it("refreshes an open browser float instead of opening the sidebar", async () => {
    usePreviewMiniPlayerStore.getState().open(threadRef, browserMiniPlayerSource("tab-float"));

    await openTerminalLinkInPreview({
      url: "https://t3.chat/",
      threadRef,
      openPreview: async () => AsyncResult.success(snapshot),
      fallbackToBrowser: () => {},
      forceBrowser: false,
    });

    expect(usePreviewMiniPlayerStore.getState().byThreadKey["local:thread-1"]?.source).toEqual(
      browserMiniPlayerSource("tab-1"),
    );
    expect(
      selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, threadRef).isOpen,
    ).toBe(false);
  });

  it("opens the sidebar when no browser float is showing", async () => {
    await openTerminalLinkInPreview({
      url: "https://t3.chat/",
      threadRef,
      openPreview: async () => AsyncResult.success(snapshot),
      fallbackToBrowser: () => {},
      forceBrowser: false,
    });

    expect(usePreviewMiniPlayerStore.getState().byThreadKey).toEqual({});
    expect(
      selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, threadRef)?.id,
    ).toBe("browser:tab-1");
  });
});
