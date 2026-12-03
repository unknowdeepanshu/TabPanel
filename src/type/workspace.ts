type Tab = any;

type Project = {
  id: number;
  name?: string;
  tabNumber: number;
  tabs?: Tab[];
  isSaved?: boolean;
};

type Workspace = {
  id: number;
  workspaceName: string;
  projects: Project[];
  res: any;
};

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: number | null;
}

export type { Tab, Project, Workspace, WorkspaceState };
