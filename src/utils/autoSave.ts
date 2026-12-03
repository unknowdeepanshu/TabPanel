export const AUTO_SAVE_SETTINGS_KEY = "autoSaveSettings";
export const BROWSER_TRACKING_KEY = "browserTrackingEnabled";

export const AUTO_SAVE_INTERVALS = [1, 5, 10, 30] as const;
export type AutoSaveInterval = (typeof AUTO_SAVE_INTERVALS)[number];

export type AutoSaveSettings = {
  enabled: boolean;
  intervalMinutes: AutoSaveInterval;
};

export type UserSettings = {
  autoSave: AutoSaveSettings;
  trackBrowser: boolean;
};

export const DEFAULT_AUTO_SAVE_SETTINGS: AutoSaveSettings = {
  enabled: true,
  intervalMinutes: 1,
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  autoSave: DEFAULT_AUTO_SAVE_SETTINGS,
  trackBrowser: true,
};

export function isUserSettings(value: unknown): value is UserSettings {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const settings = value as {
    autoSave?: unknown;
    trackBrowser?: unknown;
  };

  return (
    isAutoSaveSettings(settings.autoSave) &&
    typeof settings.trackBrowser === "boolean"
  );
}

export function normalizeUserSettings(
  value: unknown,
  fallback: UserSettings,
): UserSettings | undefined {
  if (isUserSettings(value)) {
    return value;
  }

  if (isAutoSaveSettings(value)) {
    return { ...fallback, autoSave: value };
  }

  return undefined;
}

export function isAutoSaveSettings(value: unknown): value is AutoSaveSettings {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const settings = value as {
    enabled?: unknown;
    intervalMinutes?: unknown;
  };

  return (
    typeof settings.enabled === "boolean" &&
    AUTO_SAVE_INTERVALS.some(
      (interval) => interval === settings.intervalMinutes,
    )
  );
}
