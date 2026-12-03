import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import {
  AUTO_SAVE_SETTINGS_KEY,
  BROWSER_TRACKING_KEY,
  DEFAULT_AUTO_SAVE_SETTINGS,
  DEFAULT_USER_SETTINGS,
  isAutoSaveSettings,
  isUserSettings,
  type AutoSaveSettings,
  type UserSettings,
} from "@src/utils/autoSave";

let browserTrackingEnabled: boolean | undefined;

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

async function getBrowserTracking(): Promise<boolean> {
  if (browserTrackingEnabled !== undefined) {
    return browserTrackingEnabled;
  }

  const stored = await browser.storage.local.get(BROWSER_TRACKING_KEY);
  const trackBrowser = stored[BROWSER_TRACKING_KEY];

  if (trackBrowser === undefined) {
    browserTrackingEnabled = DEFAULT_USER_SETTINGS.trackBrowser;
    await browser.storage.local.set({
      [BROWSER_TRACKING_KEY]: browserTrackingEnabled,
    });
    return browserTrackingEnabled;
  }

  if (typeof trackBrowser !== "boolean") {
    throw new Error("Stored browser tracking setting is invalid.");
  }

  browserTrackingEnabled = trackBrowser;
  return trackBrowser;
}

async function sendTrackingMessage(message: {
  type: string;
  payload?: unknown;
}): Promise<void> {
  if (!(await getBrowserTracking())) {
    return;
  }
  await browser.runtime.sendMessage(message);
}

async function getUserSettings(): Promise<UserSettings> {
  const [autoSave, trackBrowser] = await Promise.all([
    getAutoSaveSettings(),
    getBrowserTracking(),
  ]);
  return { autoSave, trackBrowser };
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

async function syncAutoSaveAlarmSafely(
  settings: AutoSaveSettings,
): Promise<string | undefined> {
  try {
    await syncAutoSaveAlarm(settings);
    return undefined;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error("Unable to synchronize the auto-save alarm:", error);
    return `Settings were saved, but the auto-save alarm could not be updated: ${reason}`;
  }
}

export default defineBackground(() => {
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[BROWSER_TRACKING_KEY]) {
      return;
    }

    const newValue = changes[BROWSER_TRACKING_KEY].newValue;
    browserTrackingEnabled =
      typeof newValue === "boolean" ? newValue : undefined;
  });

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
          const openWindows = await browser.windows.getAll();
          if (openWindows.some((window) => window.id === message.windowsId)) {
            await browser.windows.remove(message.windowsId);
          }
          return { success: true };
        case "GET_AUTO_SAVE_SETTINGS": {
          const settings = await getAutoSaveSettings();
          await syncAutoSaveAlarm(settings);
          return { success: true, settings };
        }
        case "GET_USER_SETTINGS": {
          const settings = await getUserSettings();
          const warning = await syncAutoSaveAlarmSafely(settings.autoSave);
          return { success: true, settings, warning };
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
        case "SET_USER_SETTINGS": {
          if (!isUserSettings(message.settings)) {
            throw new Error("Invalid user settings.");
          }

          await browser.storage.local.set({
            [AUTO_SAVE_SETTINGS_KEY]: message.settings.autoSave,
            [BROWSER_TRACKING_KEY]: message.settings.trackBrowser,
          });
          browserTrackingEnabled = message.settings.trackBrowser;
          const warning = await syncAutoSaveAlarmSafely(message.settings.autoSave);
          return { success: true, settings: message.settings, warning };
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
    void sendTrackingMessage({
        type: "TAB_CREATED",
        payload: tab,
      })
      .catch((error) => {
        console.log("No React listener available:", error);
      });
  });
  browser.tabs.onRemoved.addListener((tabId, removeInfo) => {
    void sendTrackingMessage({
        type: "TAB_REMOVED",
        payload: {
          tabId,
          windowId: removeInfo.windowId,
          isWindowClosing: removeInfo.isWindowClosing,
        },
      })
      .catch(() => {});
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    void sendTrackingMessage({
        type: "TAB_UPDATED",
        payload: tab,
      })
      .catch(() => {});
  });
  browser.tabs.onAttached.addListener((tabId) => {
    void browser.tabs
      .get(tabId)
      .then((tab) =>
        sendTrackingMessage({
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
    void sendTrackingMessage({
        type: "WINDOW_CREATED",
        payload: window,
      })
      .catch(() => {});
  });
  browser.windows.onRemoved.addListener((windowId) => {
    void sendTrackingMessage({
        type: "WINDOW_CLOSED",
        payload: windowId,
      })
      .catch(() => {});
  });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "myAlarm") {
      void getAutoSaveSettings()
        .then((settings) => {
          if (settings.enabled) {
            return browser.runtime.sendMessage({ type: "myAlarm" });
          }
        })
        .catch((error) => {
          console.error("Unable to process auto-save alarm:", error);
        });
    }
  });

  void getUserSettings()
    .then((settings) => syncAutoSaveAlarm(settings.autoSave))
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
