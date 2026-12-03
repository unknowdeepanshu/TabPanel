import {
    observeFolder,
    selectBackupFolder,
    subscribeToFolderChanges,
    UpdateFolder,
    readBackupSettings,
    type FolderChange,
    checkFolderExits
} from "@src/utils/filehandler";
import { useEffect, useState } from "react";
import { Separator } from "../ui/separator";
import { IconFolder } from '@tabler/icons-react';
import { cn } from "cn";
import { browser } from "wxt/browser";
import {
    AUTO_SAVE_INTERVALS,
    AUTO_SAVE_SETTINGS_KEY,
    BROWSER_TRACKING_KEY,
    isUserSettings,
    normalizeUserSettings,
    type UserSettings,
} from "@src/utils/autoSave";
import { useAppDispatch, useAppSelector } from "@src/store/hook";
import { setUserSettings } from "@src/store/setting/settingSlice";

async function loadStoredUserSettings(): Promise<UserSettings> {
    const response = await browser.runtime.sendMessage({
        type: "GET_USER_SETTINGS",
    });
    if (!response?.success || !isUserSettings(response.settings)) {
        throw new Error(response?.error ?? "Could not load user settings.");
    }
    if (response.warning) {
        console.warn(response.warning);
    }
    return response.settings;
}

async function persistUserSettings(
    settings: UserSettings,
): Promise<{ settings: UserSettings; warning?: string }> {
    await browser.storage.local.set({
        [AUTO_SAVE_SETTINGS_KEY]: settings.autoSave,
        [BROWSER_TRACKING_KEY]: settings.trackBrowser,
    });

    try {
        const response = await browser.runtime.sendMessage({
            type: "SET_USER_SETTINGS",
            settings,
        });
        if (!response?.success) {
            return {
                settings,
                warning:
                    response?.error ??
                    "Settings were saved, but the background could not sync them.",
            };
        }
        if (response.warning) {
            return { settings, warning: response.warning };
        }
    } catch (error) {
        return {
            settings,
            warning: `Settings were saved, but the background could not sync them: ${error instanceof Error ? error.message : String(error)}`,
        };
    }
    return { settings };
}

function describeChange(change: FolderChange) {
    switch (change.type) {
        case "moved":
            return `Moved: ${change.path}${change.movedFrom ? ` (from ${change.movedFrom})` : ""}`;
        case "disappeared":
            return `Deleted or moved out: ${change.path}`;
        case "appeared":
            return `Created or moved in: ${change.path}`;
        case "modified":
            return `Modified: ${change.path}`;
        case "errored":
            return "Monitoring stopped because the selected folder is no longer available.";
        case "unknown":
            return "Some changes may have been missed.";
        default:
            return `${change.type}: ${change.path}`;
    }
}

function Setting() {
    return (
        <div className="flex h-full w-full bg-white p-4">
            <div className="flex w-full flex-col gap-3 bg-white">
                <InterverlTIme />
                <FileConnection />
            </div>
        </div>
    );
}

function FileConnection() {
    const dispatch = useAppDispatch();
    const [folderName, setFolderName] = useState("");
    const [monitoring, setMonitoring] = useState(false);
    const [monitorMessage, setMonitorMessage] = useState("");
    const [changes, setChanges] = useState<FolderChange[]>([]);
    const [errorMessage, setErrorMessage] = useState("");
    const [isSelecting, setIsSelecting] = useState(false);

    useEffect(
        () => {
            subscribeToFolderChanges((newChanges) => {
                setChanges((previousChanges) =>
                    [...newChanges, ...previousChanges].slice(0, 10),
                );
                if (newChanges.some((change) => change.type === "errored")) {
                    setMonitoring(false);
                    setMonitorMessage(
                        "Monitoring stopped because the selected folder is no longer available.",
                    );
                }
            })
            trackFolderExits()
        },
        [],
    );
    const trackFolderExits = async () => {
        setIsSelecting(true);
        setErrorMessage("");
        try {
            const name = await checkFolderExits();

            if (!name) {
                setFolderName("");
                setMonitoring(false);
                setMonitorMessage("");
                return;
            }

            setChanges([]);
            setFolderName(`${name.folder}/${name.file.name}`);

            const isMonitoring = await observeFolder();
            setMonitoring(isMonitoring);
            setMonitorMessage(
                isMonitoring
                    ? "Monitoring this folder for changes."
                    : "This browser does not support live folder monitoring.",
            );
            console.log("monitooring", isMonitoring)
        } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") {
                return;
            }
            setMonitoring(false);
            setMonitorMessage("");
            setErrorMessage(
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            setIsSelecting(false);
        }

    }
    const handleSelectFolder = async () => {
        setIsSelecting(true);
        setErrorMessage("");
        try {
            const name = await selectBackupFolder();
            setChanges([]);
            setFolderName(name);

            const storedSettings = await loadStoredUserSettings();
            const fileValue = await readBackupSettings();
            const fileSettings = normalizeUserSettings(fileValue, storedSettings);
            const persisted = fileSettings
                ? await persistUserSettings(fileSettings)
                : undefined;
            const settings = persisted?.settings ?? storedSettings;
            if (persisted?.warning) {
                setErrorMessage(persisted.warning);
            }
            if (!isUserSettings(fileValue)) {
                await UpdateFolder(undefined, settings);
            }
            dispatch(setUserSettings(settings));

            const isMonitoring = await observeFolder();
            setMonitoring(isMonitoring);
            setMonitorMessage(
                isMonitoring
                    ? "Monitoring this folder for changes."
                    : "This browser does not support live folder monitoring.",
            );
        } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") {
                return;
            }
            setMonitoring(false);
            setMonitorMessage("");
            setErrorMessage(
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            setIsSelecting(false);
        }
    };

    const isConnected = Boolean(folderName);

    return (
        <>
            <Separator />
            <div className="w-full h-fit flex  justify-between ">
                <div className="flex h-fit w-full gap-2 flex-col">
                    <h2 className="text-[1rem] font-bold text-left">Backup location</h2>  <button
                        className="h-fit w-fit"
                        onClick={handleSelectFolder}
                        disabled={isSelecting}
                    >
                        {isSelecting
                            ? "Selecting..."
                            : folderName
                                ? "Change Folder"
                                : "Select Folder & Create File"}
                    </button>
                    <div className="flex items-center gap-3">
                        {folderName && (<p className="flex gap-3"> <IconFolder color="#f97316" /> {folderName}</p>)}
                    </div>
                </div>
                <div
                    className={cn(
                        "flex h-fit w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium",
                        isConnected
                            ? "border-green-200 bg-green-50 text-green-700"
                            : "border-red-200 bg-red-50 text-red-700",
                    )}
                >
                    <span
                        className={cn(
                            "h-2 w-2 rounded-full",
                            isConnected ? "bg-green-500" : "bg-red-500",
                        )}
                    />
                    <span>{isConnected ? "Connected" : "Not connected"}</span>
                </div>
            </div>
            <Separator />
            <div className="w-full h-auto flex flex-row-reverse">
                <div className=" flex flex-col">

                    {monitorMessage && (
                        <p
                            role="status"
                            className={monitoring ? "text-green-700" : "text-amber-700"}
                        >
                            {monitorMessage}
                        </p>
                    )}
                    {errorMessage && (
                        <p role="alert" className="text-red-700">
                            {errorMessage}
                        </p>
                    )}
                    {changes.length > 0 && (
                        <>

                            <section aria-label="Recent folder changes flex" className="mt-3">
                                <h3 className="font-semibold">Recent changes</h3>
                                <ul className="list-inside list-disc">
                                    {changes.map((change, index) => (
                                        <li key={`${change.type}-${change.path}-${index}`}>
                                            {describeChange(change)}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        </>
                    )}
                </div>
            </div>
            <Separator />
        </>
    );
}
function InterverlTIme() {
    const dispatch = useAppDispatch();
    const settings = useAppSelector((state) => state.setting);
    const [isLoading, setIsLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    useEffect(() => {
        if (!settings.initialized) {
            return;
        }

        let isMounted = true;

        const syncBackupSettings = async () => {
            const currentSettings: UserSettings = {
                autoSave: settings.autoSave,
                trackBrowser: settings.trackBrowser,
            };
            try {
                if (await checkFolderExits()) {
                    const fileValue = await readBackupSettings();
                    const backupSettingsAreStale =
                        !isUserSettings(fileValue) ||
                        fileValue.autoSave.enabled !== currentSettings.autoSave.enabled ||
                        fileValue.autoSave.intervalMinutes !== currentSettings.autoSave.intervalMinutes ||
                        fileValue.trackBrowser !== currentSettings.trackBrowser;
                    if (backupSettingsAreStale) {
                        await UpdateFolder(undefined, currentSettings);
                    }
                }
            } catch (error) {
                if (isMounted) {
                    setErrorMessage(
                        `Settings loaded locally, but the backup file could not be synced: ${error instanceof Error ? error.message : String(error)}`,
                    );
                }
            }

            if (isMounted) {
                setIsLoading(false);
            }
        };

        void syncBackupSettings();

        return () => {
            isMounted = false;
        };
    }, [dispatch, settings.initialized]);

    const updateSettings = async (nextSettings: UserSettings) => {
        setIsUpdating(true);
        setErrorMessage("");
        const previousSettings: UserSettings = {
            autoSave: settings.autoSave,
            trackBrowser: settings.trackBrowser,
        };
        dispatch(setUserSettings(nextSettings));

        try {
            const persisted = await persistUserSettings(nextSettings);
            const savedSettings = persisted.settings;
            dispatch(setUserSettings(savedSettings));
            if (persisted.warning) {
                setErrorMessage(persisted.warning);
            }
            try {
                if (await checkFolderExits()) {
                    await UpdateFolder(undefined, savedSettings);
                }
            } catch (error) {
                setErrorMessage(
                    `Settings were saved locally, but the backup file could not be updated: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        } catch (error) {
            dispatch(setUserSettings(previousSettings));
            setErrorMessage(error instanceof Error ? error.message : String(error));
        } finally {
            setIsUpdating(false);
        }
    };

    return (<>
        <Separator />
        <div className="flex items-center justify-between">
            <div>
                <h2 className="text-[1rem] font-bold text-left">
                    Track browser tabs and windows
                </h2>
                <p className="text-sm text-gray-600">
                    Keep workspace data in sync with browser activity.
                </p>
            </div>
            <button
                type="button"
                aria-pressed={settings.trackBrowser}
                disabled={!settings.initialized || isLoading || isUpdating}
                className={cn(
                    "flex h-fit w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium",
                    settings.trackBrowser
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-red-200 bg-red-50 text-red-700",
                )}
                onClick={() => updateSettings({
                    ...settings,
                    trackBrowser: !settings.trackBrowser,
                })}
            >
                <span
                    className={cn(
                        "h-2 w-2 rounded-full",
                        settings.trackBrowser ? "bg-green-500" : "bg-red-500",
                    )}
                />
                <span>{settings.trackBrowser ? "ON" : "OFF"}</span>
            </button>
        </div>
        <Separator />
        <div className="flex items-center justify-between">
            <h2 className="text-[1rem] font-bold text-left">
                Save automatically
            </h2>

            <button
                type="button"
                aria-pressed={settings.autoSave.enabled}
                disabled={!settings.initialized || isLoading || isUpdating}
                className={cn(
                    "flex h-fit w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium",
                    settings.autoSave.enabled
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-red-200 bg-red-50 text-red-700",
                )}
                onClick={() => updateSettings({
                    ...settings,
                    autoSave: {
                        ...settings.autoSave,
                        enabled: !settings.autoSave.enabled,
                    },
                })}
            >
                <span
                    className={cn(
                        "h-2 w-2 rounded-full",
                        settings.autoSave.enabled ? "bg-green-500" : "bg-red-500",
                    )}
                />
                <span>{settings.autoSave.enabled ? "ON" : "OFF"}</span>
            </button>
        </div>
        <Separator />
        <div className="flex flex-col gap-3">
            <h2 className="text-[1rem] font-bold text-left">
                Save interval
            </h2>
            <div className="grid grid-cols-4 gap-1">
                {AUTO_SAVE_INTERVALS.map((interval) => {
                    const isSelected = settings.autoSave.intervalMinutes === interval;
                    return (
                        <button
                            key={interval}
                            type="button"
                            aria-pressed={isSelected}
                            disabled={!settings.initialized || isLoading || isUpdating}
                            className={cn(
                                "col-span-1 ring-black ring-1 flex text-black h-auto w-full items-center justify-center rounded-3xl p-2",
                                isSelected
                                    ? "bg-orange-500 text-white ring-0"
                                    : "hover:bg-orange-100 hover:text-white",
                            )}
                            onClick={() => updateSettings({
                                ...settings,
                                autoSave: {
                                    ...settings.autoSave,
                                    intervalMinutes: interval,
                                },
                            })}
                        >
                            <span>{interval} min</span>
                        </button>
                    );
                })}
            </div>
        </div>

        {errorMessage && (
            <p role="alert" className="text-sm text-red-600">
                {errorMessage}
            </p>
        )}
    </>)
}
export { Setting, FileConnection };
