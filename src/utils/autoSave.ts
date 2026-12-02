export const AUTO_SAVE_SETTINGS_KEY = "autoSaveSettings";

export const AUTO_SAVE_INTERVALS = [1, 5, 10, 30] as const;
export type AutoSaveInterval = (typeof AUTO_SAVE_INTERVALS)[number];

export type AutoSaveSettings = {
  enabled: boolean;
  intervalMinutes: AutoSaveInterval;
};

export const DEFAULT_AUTO_SAVE_SETTINGS: AutoSaveSettings = {
  enabled: true,
  intervalMinutes: 1,
};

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
