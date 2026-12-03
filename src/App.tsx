import "./App.css";
import Page from "@src/components/dashboard/Dahboard";
import { useAppDispatch } from "@src/store/hook"
import { filledWorkspaceData } from "@src/store/workspace/workspaceThunk/workspaceThunk"
import { useEffect } from "react";
import { browser } from "wxt/browser";
import {
  AUTO_SAVE_SETTINGS_KEY,
  BROWSER_TRACKING_KEY,
  DEFAULT_AUTO_SAVE_SETTINGS,
  DEFAULT_USER_SETTINGS,
  isAutoSaveSettings,
  type UserSettings,
} from "@src/utils/autoSave";
import { setUserSettings } from "@src/store/setting/settingSlice";

async function loadUserSettings(): Promise<UserSettings> {
  const stored = await browser.storage.local.get([
    AUTO_SAVE_SETTINGS_KEY,
    BROWSER_TRACKING_KEY,
  ]);
  const settings: UserSettings = {
    autoSave: isAutoSaveSettings(stored[AUTO_SAVE_SETTINGS_KEY])
      ? stored[AUTO_SAVE_SETTINGS_KEY]
      : DEFAULT_AUTO_SAVE_SETTINGS,
    trackBrowser:
      typeof stored[BROWSER_TRACKING_KEY] === "boolean"
        ? stored[BROWSER_TRACKING_KEY]
        : DEFAULT_USER_SETTINGS.trackBrowser,
  };
  await browser.storage.local.set({
    [AUTO_SAVE_SETTINGS_KEY]: settings.autoSave,
    [BROWSER_TRACKING_KEY]: settings.trackBrowser,
  });
  return settings;
}

function App() {
  const dispatch = useAppDispatch()
  useEffect(() => {
    loadUserSettings()
      .then((settings) => {
        dispatch(setUserSettings(settings));
        void dispatch(filledWorkspaceData(settings.trackBrowser));
      })
      .catch((error) => {
        console.error("Unable to load user settings:", error);
        dispatch(setUserSettings(DEFAULT_USER_SETTINGS));
        void dispatch(filledWorkspaceData(DEFAULT_USER_SETTINGS.trackBrowser));
      });
  }, [dispatch])
  return (
    <>
      <Page />
    </>
  );
}

export default App;
