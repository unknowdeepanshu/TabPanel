import { createAsyncThunk } from "@reduxjs/toolkit";
import type { Project, Tab, Workspace, WorkspaceState } from "@src/type/workspace";
import { readBackupData } from "@src/utils/filehandler";
import { createUniqueId, usedIds } from "@src/utils/creationId";

type BrowserTab = {
  id?: number;
  favIconUrl?: string;
  url?: string;
  title?: string;
  groupId?: number;
};

type BrowserWindow = {
  windowId?: number | undefined;
  tabs?: BrowserTab[];
};

type TabDataResponse = {
  success?: boolean;
  data?: BrowserWindow[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProject(value: unknown): value is Project {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.tabNumber === "number" &&
    (value.tabs === undefined || Array.isArray(value.tabs)) &&
    (value.isSaved === undefined || typeof value.isSaved === "boolean")
  );
}

function isWorkspace(value: unknown): value is Workspace {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    typeof value.workspaceName === "string" &&
    Array.isArray(value.projects) &&
    value.projects.every(isProject)
  );
}

function markLegacyProjectsAsSaved(workspaces: Workspace[]): Workspace[] {
  return workspaces.map((workspace) => ({
    ...workspace,
    projects: workspace.projects.map((project) => ({
      ...project,
      isSaved: project.isSaved ?? true,
    })),
  }));
}

function restoreWorkspaceState(data: unknown): WorkspaceState | undefined {
  if (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(isWorkspace)
  ) {
    const workspaces = markLegacyProjectsAsSaved(data);
    return {
      workspaces,
      activeWorkspaceId: workspaces[0].id,
    };
  }

  if (
    !isRecord(data) ||
    !Array.isArray(data.workspaces) ||
    data.workspaces.length === 0 ||
    !data.workspaces.every(isWorkspace)
  ) {
    return undefined;
  }

  const workspaces = markLegacyProjectsAsSaved(data.workspaces);
  const activeWorkspaceId =
    typeof data.activeWorkspaceId === "number" &&
    workspaces.some(
      (workspace) => workspace.id === data.activeWorkspaceId,
    )
      ? data.activeWorkspaceId
      : workspaces[0].id;

  return {
    workspaces,
    activeWorkspaceId,
  };
}

const filledWorkspaceData = createAsyncThunk<WorkspaceState, boolean>(
  "workspace/fillWorkspaceData",
  async function (trackBrowser): Promise<WorkspaceState> {
    try {
      const restoredState = restoreWorkspaceState(await readBackupData());
      if (restoredState) {
        return restoredState;
      }
    } catch (error) {
      console.error("Unable to load workspace data from backup file:", error);
    }

    if (!trackBrowser) {
      const workspaceId = createUniqueId(usedIds);
      return {
        workspaces: [
          {
            id: workspaceId,
            workspaceName: "Untitled workspace",
            projects: [],
            res: null,
          },
        ],
        activeWorkspaceId: workspaceId,
      };
    }

    const response = await new Promise<TabDataResponse>((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
        reject(new Error("Chrome runtime messaging is unavailable."));
        return;
      }

      chrome.runtime.sendMessage(
        { type: "GET_TAB_DATA" },
        (messageResponse: TabDataResponse | undefined) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(messageResponse ?? {});
        },
      );
    });

    if (response.success === false) {
      throw new Error("Unable to retrieve tab data.");
    }

    const workspaceId = createUniqueId(usedIds);
    const tabsDatas = (response.data ?? []).flatMap((browserWindow) => {
      const browserTabs = [...(browserWindow.tabs ?? [])];
      const tabPlanIndex = browserTabs.findIndex(
        (tab) => tab.title === "TabPlan",
      );
      if (tabPlanIndex !== -1) browserTabs.splice(tabPlanIndex, 1);

      const tabs: Tab[] = browserTabs.map((tab) => tab);
      if (tabs.length === 0) return [];

      return [{
        id: browserWindow.windowId ?? createUniqueId(usedIds),
        name: "Untitled Project",
        tabNumber: tabs.length,
        tabs,
        isSaved: false,
      }];
    });
    return {
      workspaces: [
        {
          id: workspaceId,
          workspaceName: "Untitled workspace",
          projects: tabsDatas,
          res: response,
        },
      ],
      activeWorkspaceId: workspaceId,
    };
  },
);

export { filledWorkspaceData };
