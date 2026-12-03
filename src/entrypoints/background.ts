import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import {
  AUTO_SAVE_SETTINGS_KEY,
  DEFAULT_AUTO_SAVE_SETTINGS,
  isAutoSaveSettings,
  type AutoSaveSettings,
} from "@src/utils/autoSave";

async function getAutoSaveSettings(): Promise<AutoSaveSettings> {
  const stored = await browser.storage.local.get(AUTO_SAVE_SETTINGS_KEY);
  const settings = stored[AUTO_SAVE_SETTINGS_KEY];

  if (settings === undefined) {
    await browser.storage.local.set({
      [AUTO_SAVE_SETTINGS_KEY]: DEFAULT_AUTO_SAVE_SETTINGS,
    });
    return DEFAULT_AUTO_SAVE_SETTINGS;
  }

  if (!isAutoSaveSettings(settings)) {
    throw new Error("Stored auto-save settings are invalid.");
  }

  return settings;
}

async function syncAutoSaveAlarm(settings: AutoSaveSettings): Promise<void> {
  if (!settings.enabled) {
    await browser.alarms.clear("myAlarm");
    return;
  }

  const alarm = await browser.alarms.get("myAlarm");
  if (alarm?.periodInMinutes !== settings.intervalMinutes) {
    await browser.alarms.create("myAlarm", {
      periodInMinutes: settings.intervalMinutes,
    });
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const handleMessage = async () => {
      switch (message.type) {
        case "GET_TAB_DATA":
          const windows = await browser.windows.getAll();
          const data = await Promise.all(
            windows.map(async (window) => {
              if (window.id === undefined) {
                throw new Error("Browser returned a window without an id.");
              }

              const tabs = await browser.tabs.query({ windowId: window.id });
              const groups = await browser.tabGroups.query({
                windowId: window.id,
              });
              const groupsWithTabs = await Promise.all(
                groups.map(async (group) => ({
                  ...group,
                  tabs: await browser.tabs.query({ groupId: group.id }),
                })),
              );

              return { windowId: window.id, tabs, groups: groupsWithTabs };
            }),
          );
          return { success: true, data };

        case "OPEN_ALL_TABS":
          const urls = message.urls as string[];
          const newWindow = await browser.windows.create({
            url: urls.length > 0 ? urls : undefined,
            type: "normal",
            focused: true,
            state: "maximized",
          });
          return {
            success: true,
            windowId: newWindow?.id,
            tabs: newWindow?.tabs,
          };
        case "CLOSE_ALL_TABS":
          const close = await browser.windows.remove(message.windowsId);
          return close;
        case "GET_AUTO_SAVE_SETTINGS": {
          const settings = await getAutoSaveSettings();
          await syncAutoSaveAlarm(settings);
          return { success: true, settings };
        }
        case "SET_AUTO_SAVE_SETTINGS": {
          if (!isAutoSaveSettings(message.settings)) {
            throw new Error("Invalid auto-save settings.");
          }

          await browser.storage.local.set({
            [AUTO_SAVE_SETTINGS_KEY]: message.settings,
          });
          await syncAutoSaveAlarm(message.settings);
          return { success: true, settings: message.settings };
        }
        default:
          break;
      }
    };
    handleMessage()
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          success: false,
          error: error.message,
        });
      });

    return true;
  });
  // tracking browser tabs and windows
  browser.tabs.onCreated.addListener((tab) => {
    void browser.runtime
      .sendMessage({
        type: "TAB_CREATED",
        payload: tab,
      })
      .catch((error) => {
        console.log("No React listener available:", error);
      });
  });
  browser.tabs.onRemoved.addListener((tabId, removeInfo) => {
    browser.runtime
      .sendMessage({
        type: "TAB_REMOVED",
        payload: {
          tabId,
          windowId: removeInfo.windowId,
        },
      })
      .catch(() => {});
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    browser.runtime
      .sendMessage({
        type: "TAB_UPDATED",
        payload: tab,
      })
      .catch(() => {});
  });
  browser.tabs.onAttached.addListener((tabId) => {
    void browser.tabs
      .get(tabId)
      .then((tab) =>
        browser.runtime.sendMessage({
          type: "TAB_UPDATED",
          payload: tab,
        }),
      )
      .catch((error) => {
        console.error("Unable to sync moved tab:", error);
      });
  });
  // tracking browser windows
  browser.windows.onCreated.addListener((window) => {
    browser.runtime
      .sendMessage({
        type: "WINDOW_CREATED",
        payload: window,
      })
      .catch(() => {});
  });
  browser.windows.onRemoved.addListener((window) => {
    browser.runtime
      .sendMessage({
        type: "WINDOW_CLOSED",
        payload: window,
      })
      .catch(() => {});
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "myAlarm") {
      browser.runtime.sendMessage({
        type: "myAlarm",
      });
      console.log("Auto-save alarm fired:", alarm);
    }
  });

  void getAutoSaveSettings()
    .then(syncAutoSaveAlarm)
    .catch((error) => {
      console.error("Failed to initialize auto-save alarm:", error);
    });

  // open the ifram in crruent browser
  let tabPlanWindowId: number | null = null;

  async function openTabPlan() {
    if (tabPlanWindowId !== null) {
      try {
        await browser.windows.get(tabPlanWindowId);
        await browser.windows.update(tabPlanWindowId, { focused: true });
        return;
      } catch {
        tabPlanWindowId = null;
      }
    }

    const window = await browser.windows.create({
      url: chrome.runtime.getURL("popup.html"),
      type: "popup",
      width: 1100,
      height: 750,
      focused: true,
    });

    tabPlanWindowId = window?.id ?? null;
  }

  browser.action.onClicked.addListener(() => {
    void openTabPlan();
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "toggle-tabplan") {
      void openTabPlan();
    }
  });

  browser.windows.onRemoved.addListener((windowId) => {
    if (windowId === tabPlanWindowId) {
      tabPlanWindowId = null;
    }
  });
});
