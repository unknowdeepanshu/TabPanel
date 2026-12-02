import Project from "../project/project";
import Tabs from "../tab/tab";
import { Field } from "@src/components/ui/field";
import { Input } from "@src/components/ui/input";
import { useState } from "react";

import type { Project as WorkspaceProject } from "@src/type/workspace";
export interface WorkspacePlannerProps {
    workspaceId: number;
    workspaceName: string;
    projects: WorkspaceProject[];
    selectedProjectId?: number;
    selectedTabId?: number;
    onProjectSelect: (projectId: number) => void;
    onTabSelect: (tabId: number) => void;
}

export function WorkspacePlanner({
    workspaceId,
    workspaceName,
    projects,
    selectedProjectId,
    selectedTabId,
    onProjectSelect,
    onTabSelect,
}: WorkspacePlannerProps) {
    const selectedProject = projects.find(
        (project) => project.id === selectedProjectId,
    );
    return (
        <div className="flex h-full w-full flex-col gap-4">
            <div className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm">
                <h1 className="flex text-3xl">{workspaceName}</h1>
                <InputInline
                    projects={projects}
                    onProjectSelect={onProjectSelect}
                    onTabSelect={onTabSelect}
                />
            </div>
            <div className="rounded-xl bg-white/90 p-4 shadow-sm">
                <Project
                    workspaceId={workspaceId}
                    projects={projects}
                    selectedProjectId={selectedProjectId}
                    onProjectSelect={onProjectSelect}
                />
            </div>
            <div className="rounded-xl bg-white/80 p-1 shadow-sm">
                <Tabs
                    selectedProjectId={selectedProjectId}
                    workspaceId={workspaceId}
                    ProjectTitle={selectedProject?.name}
                    tabs={selectedProject?.tabs ?? []}
                    selectedTabId={selectedTabId}
                    onTabSelect={onTabSelect}
                />
            </div>
        </div>
    );
}

interface InputInlineProps {
    projects: WorkspaceProject[];
    onProjectSelect: (projectId: number) => void;
    onTabSelect: (tabId: number) => void;
}

export function InputInline({
    projects,
    onProjectSelect,
    onTabSelect,
}: InputInlineProps) {
    const [query, setQuery] = useState("");
    const normalizedQuery = query.trim().toLowerCase();
    const projectMatches = normalizedQuery
        ? projects.filter((project) =>
            project.name?.toLowerCase().includes(normalizedQuery),
        )
        : [];
    const tabMatches = normalizedQuery
        ? projects.flatMap((project) =>
            (project.tabs ?? [])
                .filter((tab) =>
                    [tab.title, tab.url, tab?.favIconUrl].some(
                        (value) =>
                            typeof value === "string" &&
                            value.toLowerCase().includes(normalizedQuery),
                    ),
                )
                .map((tab) => ({ project, tab })),
        )
        : [];

    const selectProject = (projectId: number) => {
        onProjectSelect(projectId);
        setQuery("");
    };

    const selectTab = (projectId: number, tabId: number) => {
        onProjectSelect(projectId);
        onTabSelect(tabId);
        setQuery("");
    };

    return (
        <div className="relative">
            <Field orientation="horizontal">
                <Input
                    type="search"
                    placeholder="Search projects and tabs..."
                    aria-label="Search projects and tabs"
                    aria-expanded={normalizedQuery.length > 0}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="ring-1"
                />
            </Field>
            {normalizedQuery && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-md border bg-white p-2 shadow-lg">
                    {projectMatches.length === 0 && tabMatches.length === 0 ? (
                        <p className="px-2 py-1 text-sm text-gray-500">
                            No projects or tabs found.
                        </p>
                    ) : (
                        <>
                            {projectMatches.length > 0 && (
                                <section >
                                    <h2 className="px-2 py-1 text-xs text-left font-semibold  uppercase text-gray-500">
                                        Projects
                                    </h2>
                                    {projectMatches.map((project) => (
                                        <button
                                            key={project.id}
                                            type="button"
                                            className="block w-full rounded px-2 py-1.5 text-left hover:text-white hover:bg-orange-100"

                                            onClick={() =>
                                                selectProject(project.id)
                                            }
                                        >
                                            {project.name || "Untitled project"}
                                        </button>
                                    ))}
                                </section>
                            )}
                            {tabMatches.length > 0 && (
                                <section>
                                    <h2 className="px-2 py-1 text-xs text-left font-semibold uppercase text-gray-500">
                                        Tabs
                                    </h2>
                                    {tabMatches.map(({ project, tab }) => (
                                        <>
                                            <div className="flex gap-2 items-center hover:bg-orange-100 hover:text-white rounded-2xl p-3">

                                                <img src={tab.favIconUrl} alt={tab.title} className="size-10" />
                                                <button
                                                    key={`${project.id}-${tab.id}`}
                                                    type="button"
                                                    className="block w-full rounded px-2 py-1.5 text-left "
                                                    onClick={() =>
                                                        selectTab(project.id, tab.id)
                                                    }
                                                >
                                                    <span className="block truncate">
                                                        {tab.title || tab.url || "Untitled tab"}
                                                    </span>
                                                    <span className="block truncate text-xs text-gray-500">
                                                        {project.name || "Untitled project"}
                                                    </span>
                                                </button>
                                            </div>
                                        </>
                                    ))}
                                </section>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}