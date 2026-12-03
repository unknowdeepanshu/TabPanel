import type { UserSettings } from "./autoSave";

//web api indexdb api
let DB_NAME = "tabplan-db";
let STORE_NAME = "file_handler";
async function openDB(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, rejects) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => rejects(request.error);
  });
}
async function saveHandle(key: string, handle: FileSystemHandle) {
  const db = await openDB();

  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(handle, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function getHandle<T extends FileSystemHandle>(
  key: string,
): Promise<T | undefined> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(key);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
//File handling api

export type FolderChange = {
  type: string;
  path: string;
  movedFrom?: string;
};

type FileSystemChangeRecordLike = {
  type: string;
  changedHandle?: { name: string } | null;
  relativePathComponents?: string[] | null;
  relativePathMovedFrom?: string[] | null;
};

type FileSystemObserverLike = {
  observe: (
    handle: FileSystemDirectoryHandle,
    options: { recursive: boolean },
  ) => Promise<void>;
  disconnect: () => void;
};

type FileSystemObserverConstructor = new (
  callback: (records: FileSystemChangeRecordLike[]) => void,
) => FileSystemObserverLike;

let folderObserver: FileSystemObserverLike | undefined;
const folderChangeListeners = new Set<(changes: FolderChange[]) => void>();

function subscribeToFolderChanges(listener: (changes: FolderChange[]) => void) {
  folderChangeListeners.add(listener);
  return () => {
    folderChangeListeners.delete(listener);
  };
}
async function checkFileExists(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
): Promise<FileSystemFileHandle | undefined> {
  try {
    // Do NOT pass { create: true }, or it will create the file if missing
    return await dirHandle.getFileHandle(fileName);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "NotFoundError"
    ) {
      return undefined;
    }
    // Re-throw unexpected errors (e.g., PermissionDeniedError, TypeMismatchError)
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readBackupDocument(
  fileHandle: FileSystemFileHandle,
): Promise<Record<string, unknown>> {
  const contents = await (await fileHandle.getFile()).text();
  if (!contents.trim()) {
    return {};
  }

  const document: unknown = JSON.parse(contents);
  if (!isRecord(document)) {
    throw new Error("Backup file must contain a JSON object.");
  }
  return document;
}

async function assertBackupPermission(
  fileHandle: FileSystemFileHandle,
): Promise<void> {
  const permission = await (
    fileHandle as FileSystemFileHandle & {
      queryPermission: (options: {
        mode: "readwrite";
      }) => Promise<PermissionState>;
    }
  ).queryPermission({ mode: "readwrite" });

  if (permission !== "granted") {
    throw new Error("File permission needs to be granted again");
  }
}

async function readBackupSettings(): Promise<unknown> {
  const fileHandle = await getHandle<FileSystemFileHandle>("backup-file");
  if (!fileHandle) {
    return undefined;
  }

  await assertBackupPermission(fileHandle);
  const document = await readBackupDocument(fileHandle);
  return document.setting;
}

async function readBackupData(): Promise<unknown> {
  const fileHandle = await getHandle<FileSystemFileHandle>("backup-file");
  if (!fileHandle) {
    return undefined;
  }

  await assertBackupPermission(fileHandle);
  const document = await readBackupDocument(fileHandle);
  return document.data;
}

async function selectBackupFolder() {
  const directoryHandle = await (
    window as unknown as Window & {
      showDirectoryPicker: (options: {
        mode: "readwrite";
      }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker({
    mode: "readwrite",
  });

  await saveHandle("backup-folder", directoryHandle);
  const existingFile = await checkFileExists(
    directoryHandle,
    "TablePlanerData.json",
  );
  if (existingFile) {
    await saveHandle("backup-file", existingFile);
    return existingFile.name;
  }

  const fileHandle = await directoryHandle.getFileHandle(
    "TablePlanerData.json",
    { create: true },
  );
  await saveHandle("backup-file", fileHandle);
  await UpdateFolder();
  return directoryHandle.name;
}

let folderWriteQueue: Promise<void> = Promise.resolve();

async function UpdateFolder(
  data?: unknown,
  settings?: UserSettings,
): Promise<void> {
  const write = folderWriteQueue.then(async () => {
    const fileHandle = await getHandle<FileSystemFileHandle>("backup-file");

    if (!fileHandle) {
      throw new Error("No backup file selected");
    }

    await assertBackupPermission(fileHandle);
    const previousDocument = await readBackupDocument(fileHandle);
    const backupDocument = {
      ...previousDocument,
      project: previousDocument.project ?? "TabPlaner",
      data:
        data !== undefined
          ? data
          : previousDocument.data ?? [],
      setting:
        settings !== undefined
          ? settings
          : previousDocument.setting ?? [],
      createdAt: previousDocument.createdAt ?? new Date().toISOString(),
    };

    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(backupDocument, null, 2));
    await writable.close();
  });
  folderWriteQueue = write.catch(() => undefined);
  await write;
}

async function observeFolder(): Promise<boolean> {
  const directoryHandle =
    await getHandle<FileSystemDirectoryHandle>("backup-folder");

  if (!directoryHandle) {
    throw new Error("No backup folder selected");
  }

  const Observer = (
    window as Window & {
      FileSystemObserver?: FileSystemObserverConstructor;
    }
  ).FileSystemObserver;

  if (!Observer) {
    return false;
  }

  folderObserver?.disconnect();
  const observer = new Observer((records) => {
    const changes = records.map((record) => ({
      type: record.type,
      path:
        record.relativePathComponents?.join("\\") ??
        record.changedHandle?.name ??
        directoryHandle.name,
      movedFrom: record.relativePathMovedFrom?.join("\\") || undefined,
    }));
    for (const listener of folderChangeListeners) {
      listener(changes);
    }
  });

  await observer.observe(directoryHandle, {
    recursive: true,
  });
  folderObserver = observer;
  return true;
}
async function checkFolderExits() {
  const fileHandle = await getHandle<FileSystemFileHandle>("backup-file");
  const folderHandle =
    await getHandle<FileSystemDirectoryHandle>("backup-folder");

  if (!fileHandle || !folderHandle) {
    return undefined;
  }

  const filePermission = await (
    fileHandle as FileSystemFileHandle & {
      queryPermission: (options: {
        mode: "readwrite";
      }) => Promise<PermissionState>;
    }
  ).queryPermission({ mode: "readwrite" });
  const folderPermission = await (
    folderHandle as FileSystemDirectoryHandle & {
      queryPermission: (options: {
        mode: "readwrite";
      }) => Promise<PermissionState>;
    }
  ).queryPermission({ mode: "readwrite" });

  if (filePermission !== "granted" || folderPermission !== "granted") {
    throw new Error("File permission needs to be granted again");
  }

  const file = await fileHandle.getFile();
  return { folder: folderHandle.name, file };
}

export {
  selectBackupFolder,
  UpdateFolder,
  readBackupSettings,
  readBackupData,
  observeFolder,
  subscribeToFolderChanges,
  checkFolderExits,
};
