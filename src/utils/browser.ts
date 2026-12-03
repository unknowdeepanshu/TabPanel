import { useEffect } from "react";
import { useAppDispatch } from "@src/store/hook";
import { updateProject } from "@src/store/workspace/workspaceSlice";
import { browser } from "wxt/browser";
import { UpdateFolder } from "./filehandler";
import type { UserSettings } from "./autoSave";

export function useOpenAllTabs() {
  const dispatch = useAppDispatch();

  async function openAllTabs({
    workspaceId,
    urls,
    windowsId,
    projectId,
  }: {
    workspaceId?: number;
    urls: string[];
    windowsId: number;
    projectId: number;
  }) {
    const data = await browser.runtime.sendMessage({
      type: "OPEN_ALL_TABS",
      urls,
    });
    if (
      !data?.success ||
      typeof data.windowId !== "number" ||
      !Array.isArray(data.tabs)
    ) {
      throw new Error("Unable to open the saved project tabs.");
    }

    dispatch(
      updateProject({
        projectId,
        workspaceId: workspaceId!,
        project: {
          id: data.windowId,
          tabNumber: data.tabs.length,
          tabs: data.tabs,
        },
      }),
    );

    await browser.runtime.sendMessage({
      type: "CLOSE_ALL_TABS",
      windowsId,
    });
  }

  async function closeAllTabs(windowsId: number) {
    const response = await browser.runtime.sendMessage({
      type: "CLOSE_ALL_TABS",
      windowsId,
    });
    if (!response?.success) {
      throw new Error("Unable to close the browser window.");
    }
  }
  return { openAllTabs, closeAllTabs };
}

export function useSaveAlrams(
  data: unknown,
  settings: UserSettings,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleMessage = (message: { type?: string }) => {
      if (message.type === "myAlarm") {
        void UpdateFolder(data, {
          autoSave: settings.autoSave,
          trackBrowser: settings.trackBrowser,
        }).catch((error) => {
          console.error("Unable to save backup file", error);
        });
      }
    };

    browser.runtime.onMessage.addListener(handleMessage);
    return () => browser.runtime.onMessage.removeListener(handleMessage);
  }, [data, enabled, settings.autoSave, settings.trackBrowser]);
}
