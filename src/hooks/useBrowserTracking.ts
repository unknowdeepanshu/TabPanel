import { useAppDispatch } from "@src/store/hook";
import {
  addTab,
  removeTab,
  updateTab,
  addProject,
  syncOpenBrowserWindows,
  handleWindowClosed,
} from "@src/store/workspace/workspaceSlice";
import type { Tab } from "@src/type/workspace";
import { useEffect } from "react";
import { browser } from "wxt/browser";

type BrowserWindowData = {
  windowId?: number;
  tabs?: Tab[];
};

type TabDataResponse = {
  success?: boolean;
  error?: string;
  data?: BrowserWindowData[];
};

type PendingTabRemoval = {
  tabIds: Set<number>;
  timer: ReturnType<typeof setTimeout>;
};

export default function useBrowserTrack(workSpaceID?: number, enabled = true) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;
    let isSyncing = true;
    const pendingMessages: any[] = [];
    const pendingTabRemovals = new Map<number, PendingTabRemoval>();
    const closedWindowIds = new Set<number>();

    const cancelPendingTabRemovals = (windowId: number) => {
      const pending = pendingTabRemovals.get(windowId);
      if (pending) {
        clearTimeout(pending.timer);
        pendingTabRemovals.delete(windowId);
      }
    };

    const queueTabRemoval = (payload: {
      tabId?: number;
      windowId?: number;
    }) => {
      if (
        typeof payload.tabId !== "number" ||
        typeof payload.windowId !== "number" ||
        closedWindowIds.has(payload.windowId)
      ) {
        return;
      }

      const previous = pendingTabRemovals.get(payload.windowId);
      if (previous) {
        clearTimeout(previous.timer);
        previous.tabIds.add(payload.tabId);
      }

      const tabIds = previous?.tabIds ?? new Set<number>([payload.tabId]);
      const timer = setTimeout(() => {
        pendingTabRemovals.delete(payload.windowId!);
        if (closedWindowIds.has(payload.windowId!)) {
          return;
        }
        for (const tabId of tabIds) {
          dispatch(removeTab({ tabId, windowId: payload.windowId! }));
        }
      }, 200);
      pendingTabRemovals.set(payload.windowId, { tabIds, timer });
    };

    const handleMessage = (message: any) => {
      switch (message.type) {
        case "TAB_CREATED":
          const tab: any = message.payload;
          return dispatch(addTab({ Tab: tab }));
        case "TAB_REMOVED":
          const tabs = message.payload;
          if (tabs.isWindowClosing) {
            closedWindowIds.add(tabs.windowId);
            cancelPendingTabRemovals(tabs.windowId);
            return dispatch(handleWindowClosed(tabs.windowId));
          }
          return queueTabRemoval(tabs);
        case "TAB_UPDATED":
          const Tab = message.payload;
          return dispatch(updateTab({ Tab }));
        case "WINDOW_CREATED":
          const windowCreated = message.payload;
          if (typeof windowCreated?.id === "number") {
            closedWindowIds.delete(windowCreated.id);
          }
          // console.log("this is windowCreated", windowCreated);
          if (workSpaceID === undefined) return;
          return dispatch(
            addProject({
              workspaceId: workSpaceID,
              project: {
                id: windowCreated?.id,
                name: "Untitled Project",
                tabNumber: 0,
                tabs: [],
                isSaved: false,
              },
            }),
          );
        case "WINDOW_CLOSED":
          if (typeof message.payload === "number") {
            closedWindowIds.add(message.payload);
            cancelPendingTabRemovals(message.payload);
          }
          return dispatch(handleWindowClosed(message.payload));
        default:
          break;
      }
    };

    const queueOrHandleMessage = (message: any) => {
      if (isSyncing) {
        pendingMessages.push(message);
      } else {
        handleMessage(message);
      }
    };

    browser.runtime.onMessage.addListener(queueOrHandleMessage);

    void browser.runtime
      .sendMessage({ type: "GET_TAB_DATA" })
      .then((response: TabDataResponse) => {
        if (!response?.success) {
          throw new Error(
            response?.error ?? "Unable to retrieve browser tabs.",
          );
        }
        if (workSpaceID !== undefined) {
          dispatch(
            syncOpenBrowserWindows({
              workspaceId: workSpaceID,
              windows: response.data ?? [],
            }),
          );
        }
      })
      .catch((error) => {
        console.error("Unable to synchronize open browser windows:", error);
      })
      .finally(() => {
        if (!active) {
          return;
        }
        isSyncing = false;
        for (const message of pendingMessages) {
          handleMessage(message);
        }
      });

    return () => {
      active = false;
      browser.runtime.onMessage.removeListener(queueOrHandleMessage);
      for (const pending of pendingTabRemovals.values()) {
        clearTimeout(pending.timer);
      }
      pendingTabRemovals.clear();
    };
  }, [dispatch, workSpaceID, enabled]);
}
