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

export default function useBrowserTrack(
  workSpaceID?: number,
  enabled = true,
) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;
    let isSyncing = true;
    const pendingMessages: any[] = [];

    const handleMessage = (message: any) => {
      switch (message.type) {
        case "TAB_CREATED":
          const tab: any = message.payload;
          return dispatch(addTab({ Tab: tab }));
        case "TAB_REMOVED":
          const tabs = message.payload;
          if (tabs.isWindowClosing) {
            return dispatch(handleWindowClosed(tabs.windowId));
          }
          return dispatch(removeTab(tabs));
        case "TAB_UPDATED":
          const Tab = message.payload;
          return dispatch(updateTab({ Tab }));
        case "WINDOW_CREATED":
          const windowCreated = message.payload;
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
          throw new Error(response?.error ?? "Unable to retrieve browser tabs.");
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
    };
  }, [dispatch, workSpaceID, enabled]);
}
