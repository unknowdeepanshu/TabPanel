import {
    observeFolder,
    selectBackupFolder,
    subscribeToFolderChanges,
    UpdateFolder,
    type FolderChange,
    checkFolderExits
} from "@src/utils/filehandler";
import { useEffect, useState } from "react";
import { Separator } from "../ui/separator";
import { IconFolder } from '@tabler/icons-react';
import { cn } from "cn";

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
            await UpdateFolder();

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
    return (<>
        <Separator />
        <div className="flex flex-col gap-3">
            <h2 className="text-[1rem] font-bold text-left">
                Save interval
            </h2>
            <div className="grid grid-cols-4">
                <div className="col-span-1 w-full h-auto rounded-3xl p-2 flex justify-center items-center hover:bg-orange-100 hover:text-white">
                    <span>1 min</span>
                </div>
                <div className="col-span-1 w-full h-auto rounded-3xl p-2 flex justify-center items-center hover:bg-orange-100 hover:text-white">
                    <span>5 min</span>
                </div>
                <div className="col-span-1 w-full h-auto rounded-3xl p-2 flex justify-center items-center hover:bg-orange-100 hover:text-white">
                    <span>10 min</span>
                </div>
                <div className="col-span-1 w-full h-auto rounded-3xl p-2 flex justify-center items-center hover:bg-orange-100 hover:text-white">
                    <span>30 min</span>
                </div>
            </div>
        </div>
    </>)
}
export { Setting, FileConnection };
