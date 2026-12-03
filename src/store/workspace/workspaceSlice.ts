import { createSlice } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";
import type { Workspace, Project, WorkspaceState } from "@src/type/workspace";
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

          workspace.projects = workspace.projects.filter(
            (project, index) =>
              index === projectIndex ||
              project.id !== action.payload.project.id,
          );

          const updatedProjectIndex = workspace.projects.findIndex(
            (project) => project.id === action.payload.projectId,
          );

          if (updatedProjectIndex !== -1) {
            workspace.projects[updatedProjectIndex] = updatedProject;
          }
        }
      }
    },
    // tabs methods
    addTab: (state, action: PayloadAction<{ Tab: any }>) => {
      upsertWorkspaceTab(state, action.payload.Tab);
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
      state.workspaces = action.payload;
      state.activeWorkspaceId = action.payload[0]?.id ?? null;
    });
  },
});

export const {
  addWorkspace,
  removeWorkspace,
  renameWorkspace,
  addProject,
  removeProject,
  renameProject,
  updateProject,
  addTab,
  removeTab,
  updateTab,
} = workspaceSlice.actions;

export default workspaceSlice.reducer;
