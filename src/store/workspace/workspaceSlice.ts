import { createSlice } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";
import type { Tab, Workspace, Project, WorkspaceState } from "@src/type/workspace";
import { filledWorkspaceData } from "./workspaceThunk/workspaceThunk";

const initialState: WorkspaceState = {
  workspaces: [],
  activeWorkspaceId: null,
};

function upsertWorkspaceTab(state: WorkspaceState, tab: Tab) {
  if (typeof tab.id !== "number" || typeof tab.windowId !== "number") {
    console.error("Ignoring browser tab without a numeric id or windowId:", tab);
    return;
  }

  const projects = state.workspaces.flatMap((workspace) => workspace.projects);
  const project = projects.find((item) => item.id === tab.windowId);
  if (!project) {
    console.error("Unable to find project for browser window:", tab.windowId);
    return;
  }

  for (const candidate of projects) {
    if (candidate === project || !candidate.tabs) {
      continue;
    }

    candidate.tabs = candidate.tabs.filter(
      (existingTab) => existingTab.id !== tab.id,
    );
    candidate.tabNumber = candidate.tabs.length;
  }

  project.tabs ??= [];
  const existingIndex = project.tabs.findIndex(
    (existingTab) => existingTab.id === tab.id,
  );
  if (existingIndex === -1) {
    project.tabs.push(tab);
  } else {
    project.tabs = project.tabs.filter(
      (existingTab, index) =>
        existingTab.id !== tab.id || index === existingIndex,
    );
    const updatedIndex = project.tabs.findIndex(
      (existingTab) => existingTab.id === tab.id,
    );
    project.tabs[updatedIndex] = tab;
  }
  project.tabNumber = project.tabs.length;
}

export const workspaceSlice = createSlice({
  name: "workspace",
  initialState,
  reducers: {
    // workspace methods
    addWorkspace: (state, action: PayloadAction<Workspace>) => {
      state.workspaces.push(action.payload);
      state.activeWorkspaceId = action.payload.id;
    },
    removeWorkspace: (state, action: PayloadAction<number>) => {
      state.workspaces = state.workspaces.filter(
        (workspace) => workspace.id !== action.payload,
      );

      if (state.activeWorkspaceId === action.payload) {
        state.activeWorkspaceId = state.workspaces[0]?.id ?? null;
      }
    },
    renameWorkspace: (
      state,
      action: PayloadAction<{
        id: number | null;
        workspaceName: string | null;
      }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.id,
      );

      if (workspace && action.payload.workspaceName !== null) {
        workspace.workspaceName = action.payload.workspaceName;
      }
    },
    // project methods
    addProject: (
      state,
      action: PayloadAction<{ workspaceId: number; project: Project }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.workspaceId,
      );

      if (workspace) {
        const projectExists = workspace.projects.some(
          (project) => project.id === action.payload.project.id,
        );

        if (!projectExists) {
          workspace.projects.push(action.payload.project);
        }
      }
    },
    renameProject: (
      state,
      action: PayloadAction<{
        projectId: number;
        ProjectName: string;
      }>,
    ) => {
      const project = state.workspaces
        .flatMap((workspace) => workspace.projects)
        .find((project) => project.id === action.payload.projectId);

      if (project && action.payload.ProjectName !== null) {
        project.name = action.payload.ProjectName;
      }
    },
    removeProject: (
      state,
      action: PayloadAction<{ workspaceId: number; projectId: number }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.workspaceId,
      );

      if (workspace) {
        workspace.projects = workspace.projects.filter(
          (project) => project.id !== action.payload.projectId,
        );
      }
    },
    saveProject: (
      state,
      action: PayloadAction<{ workspaceId: number; projectId: number }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.workspaceId,
      );
      const project = workspace?.projects.find(
        (item) => item.id === action.payload.projectId,
      );
      if (project) {
        project.isSaved = true;
      }
    },
    handleWindowClosed: (state, action: PayloadAction<number>) => {
      for (const workspace of state.workspaces) {
        const project = workspace.projects.find(
          (item) => item.id === action.payload,
        );
        if (
          project &&
          (project.isSaved !== true || (project.tabs?.length ?? 0) === 0)
        ) {
          workspace.projects = workspace.projects.filter(
            (item) => item.id !== action.payload,
          );
        }
      }
    },
    updateProject: (
      state,
      action: PayloadAction<{
        workspaceId: number;
        project: Project;
        projectId: number;
      }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.workspaceId,
      );

      if (workspace) {
        const projectIndex = workspace.projects.findIndex(
          (project) => project.id === action.payload.projectId,
        );

        if (projectIndex !== -1) {
          const existingProject = workspace.projects[projectIndex];
          const updatedProject = {
            ...existingProject,
            ...action.payload.project,
          };

          workspace.projects[projectIndex] = updatedProject;
          workspace.projects = workspace.projects.filter(
            (project, index) =>
              index === projectIndex ||
              project.id !== updatedProject.id,
          );
        }
      }
    },
    // tabs methods
    addTab: (state, action: PayloadAction<{ Tab: any }>) => {
      upsertWorkspaceTab(state, action.payload.Tab);
    },
    syncOpenBrowserWindows: (
      state,
      action: PayloadAction<{
        workspaceId: number;
        windows: Array<{ windowId?: number; tabs?: Tab[] }>;
      }>,
    ) => {
      const workspace = state.workspaces.find(
        (item) => item.id === action.payload.workspaceId,
      );
      if (!workspace) {
        return;
      }

      const openWindowIds = new Set(
        action.payload.windows.flatMap((windowData) =>
          typeof windowData.windowId === "number" ? [windowData.windowId] : [],
        ),
      );

      for (const windowData of action.payload.windows) {
        const windowId = windowData.windowId;
        if (typeof windowId !== "number") {
          continue;
        }

        const allTabs = windowData.tabs ?? [];
        const tabs = allTabs.filter(
          (tab) =>
            tab?.title !== "TabPlan" &&
            typeof tab?.id === "number" &&
            tab.windowId === windowId,
        );
        if (allTabs.length > 0 && tabs.length === 0) {
          continue;
        }

        let project = state.workspaces
          .flatMap((item) => item.projects)
          .find((item) => item.id === windowId);
        if (!project) {
          workspace.projects.push({
            id: windowId,
            name: "Untitled Project",
            tabNumber: 0,
            tabs: [],
            isSaved: false,
          });
          project = state.workspaces
            .flatMap((item) => item.projects)
            .find((item) => item.id === windowId);
        }
        if (!project) {
          continue;
        }

        project.tabs = [];
        for (const tab of tabs) {
          upsertWorkspaceTab(state, tab);
        }
        project.tabNumber = project.tabs?.length ?? 0;
      }

      for (const candidateWorkspace of state.workspaces) {
        candidateWorkspace.projects = candidateWorkspace.projects.filter(
          (project) =>
            openWindowIds.has(project.id) ||
            (project.isSaved === true && (project.tabs?.length ?? 0) > 0),
        );
      }
    },
    removeTab: (
      state,
      action: PayloadAction<{ tabId: number; windowId: number }>,
    ) => {
      const tabId = action.payload.tabId;
      if (typeof tabId === "number") {
        for (const project of state.workspaces.flatMap(
          (workspace) => workspace.projects,
        )) {
          if (project.tabs) {
            project.tabs = project.tabs.filter((tab) => tab.id !== tabId);
            project.tabNumber = project.tabs.length;
          }
        }
      }
    },
    updateTab: (state, action: PayloadAction<{ Tab: any }>) => {
      upsertWorkspaceTab(state, action.payload.Tab);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(filledWorkspaceData.fulfilled, (state, action) => {
      state.workspaces = action.payload.workspaces;
      state.activeWorkspaceId = action.payload.activeWorkspaceId;
    });
  },
});

export const {
  addWorkspace,
  removeWorkspace,
  renameWorkspace,
  addProject,
  removeProject,
  saveProject,
  handleWindowClosed,
  renameProject,
  updateProject,
  addTab,
  syncOpenBrowserWindows,
  removeTab,
  updateTab,
} = workspaceSlice.actions;

export default workspaceSlice.reducer;
