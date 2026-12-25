import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import type {
  SidebarProjectGroupingMode,
  SidebarProjectSortOrder,
} from "@t3tools/contracts/settings";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";
import { mSource, type M } from "gt-i18n";

import type { EnvironmentProject, EnvironmentThreadShell } from "./models.ts";
import {
  buildProjectGroups,
  memberIconFallbacks,
  pickableProjectGroups,
  projectDisplayNamesByKey,
  resolveProjectFilterGroups,
  resolveScratchProjectScopeKey,
  type ProjectFilterMode,
} from "./projectGrouping.ts";
import { getThreadSortTimestamp, toSortableTimestamp } from "./threadSort.ts";

/** The project choices of a mobile thread list's filter: one per project group. */
export type HomeProjectSortOrder = Exclude<SidebarProjectSortOrder, "manual">;

export interface HomeProjectScope {
  readonly key: string;
  readonly title: string;
  readonly representative: EnvironmentProject;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly projectRefs: ReadonlyArray<ScopedProjectRef>;
  readonly pinned: boolean;
  readonly archived: boolean;
}

const projectKey = (environmentId: EnvironmentId, projectId: ProjectId) =>
  `${environmentId}:${projectId}`;

function getProjectSortTimestamp(
  project: EnvironmentProject,
  sortOrder: HomeProjectSortOrder,
): number {
  return sortOrder === "created_at"
    ? (toSortableTimestamp(project.createdAt) ?? Number.NEGATIVE_INFINITY)
    : (toSortableTimestamp(project.updatedAt) ??
        toSortableTimestamp(project.createdAt) ??
        Number.NEGATIVE_INFINITY);
}

export function buildHomeProjectScopes(
  input: {
    readonly projects: ReadonlyArray<EnvironmentProject>;
    readonly environmentId: EnvironmentId | null;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
  resolve: M = mSource,
): ReadonlyArray<HomeProjectScope> {
  const projects = input.projects.filter(
    (project) => input.environmentId === null || project.environmentId === input.environmentId,
  );
  return buildProjectGroups(
    {
      projects,
      groupScratchProjects: true,
      settings: {
        sidebarProjectGroupingMode: input.projectGroupingMode,
        sidebarProjectGroupingOverrides: {},
      },
    },
    resolve,
  ).map((group) => {
    return {
      key: group.key,
      title: group.label,
      representative: group.representative,
      projects: group.members.map((member) => member.project),
      projectRefs: group.memberProjectRefs,
      pinned: group.pinned,
      archived: group.archived,
    };
  });
}

/** For each checkout, the projects in its group whose icons its rows try when it has none. */
export function homeProjectIconFallbacksByKey(scopes: ReadonlyArray<HomeProjectScope>) {
  return new Map(
    scopes.flatMap((scope) =>
      scope.projects.flatMap((project) => {
        const fallbacks = memberIconFallbacks(scope.projects, scope.representative, project);
        return fallbacks.length > 0
          ? [[projectKey(project.environmentId, project.id), fallbacks] as const]
          : [];
      }),
    ),
  );
}

export function homeProjectDisplayNamesByKey(
  projects: ReadonlyArray<EnvironmentProject>,
  scopes: ReadonlyArray<HomeProjectScope>,
) {
  return projectDisplayNamesByKey(
    projects,
    scopes.map((scope) => ({
      key: scope.key,
      label: scope.title,
      memberProjectRefs: scope.projectRefs,
    })),
  );
}

/** The scope the thread list's project filter shows; an archived or unknown key shows all projects. */
export function resolveHomeProjectFilterScope(
  scopes: ReadonlyArray<HomeProjectScope>,
  projects: ReadonlyArray<EnvironmentProject>,
  options: {
    readonly selectedProjectKey: string | null;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
): HomeProjectScope | null {
  // A legacy per-environment scratch key resolves here; the stored value is only
  // rewritten when the user picks a filter.
  const key = resolveScratchProjectScopeKey(options.selectedProjectKey, projects, {
    sidebarProjectGroupingMode: options.projectGroupingMode,
    sidebarProjectGroupingOverrides: {},
  });
  return pickableProjectGroups(scopes).find((scope) => scope.key === key) ?? null;
}

export interface HomeProjectFilter {
  readonly mode: ProjectFilterMode;
  /** The active mode's projects: shown in "show", hidden in "hide". Empty when nothing is filtered. */
  readonly chosen: ReadonlyArray<HomeProjectScope>;
  /** The listed project groups, or null for every project. */
  readonly scopes: ReadonlyArray<HomeProjectScope> | null;
  /** The listed projects, or null for every project. */
  readonly projectRefs: ReadonlyArray<ScopedProjectRef> | null;
  /** Changes whenever the listed projects do. */
  readonly key: string;
}

/** The thread list's project filter; archived or unknown keys filter nothing. */
export function resolveHomeProjectFilter(
  scopes: ReadonlyArray<HomeProjectScope>,
  projects: ReadonlyArray<EnvironmentProject>,
  options: {
    readonly projectFilterMode: ProjectFilterMode;
    readonly shownProjectKeys: ReadonlyArray<string>;
    readonly hiddenProjectKeys: ReadonlyArray<string>;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
): HomeProjectFilter {
  const mode = options.projectFilterMode;
  // A legacy per-environment scratch key resolves here; the stored value is only
  // rewritten when the user picks a filter.
  const keys = (mode === "hide" ? options.hiddenProjectKeys : options.shownProjectKeys).map(
    (key) =>
      resolveScratchProjectScopeKey(key, projects, {
        sidebarProjectGroupingMode: options.projectGroupingMode,
        sidebarProjectGroupingOverrides: {},
      }) ?? key,
  );
  const listed = resolveProjectFilterGroups({ groups: scopes, mode, keys, keyOf: (s) => s.key });
  if (listed.length === 0) {
    return { mode, chosen: [], scopes: null, projectRefs: null, key: "all" };
  }
  const chosen = pickableProjectGroups(scopes).filter((scope) => keys.includes(scope.key));
  return {
    mode,
    chosen,
    scopes: listed,
    projectRefs: listed.flatMap((scope) => scope.projectRefs),
    key: `${mode}:${chosen.map((scope) => scope.key).join(",")}`,
  };
}

export function sortHomeProjectScopes(input: {
  readonly scopes: ReadonlyArray<HomeProjectScope>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly pendingTasks: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
    readonly createdAt: string;
  }>;
  readonly projectSortOrder: HomeProjectSortOrder;
}): ReadonlyArray<HomeProjectScope> {
  const scopeKeyByProjectRef = new Map(
    input.scopes.flatMap((scope) =>
      scope.projectRefs.map(
        (projectRef) =>
          [projectKey(projectRef.environmentId, projectRef.projectId), scope.key] as const,
      ),
    ),
  );
  const latestActivityByScope = new Map<string, number>();
  const recordActivity = (scopeKey: string | undefined, timestamp: number) => {
    if (!scopeKey || !Number.isFinite(timestamp)) return;
    latestActivityByScope.set(
      scopeKey,
      Math.max(latestActivityByScope.get(scopeKey) ?? Number.NEGATIVE_INFINITY, timestamp),
    );
  };

  for (const thread of input.threads) {
    if (thread.archivedAt !== null) continue;
    recordActivity(
      scopeKeyByProjectRef.get(projectKey(thread.environmentId, thread.projectId)),
      getThreadSortTimestamp(thread, input.projectSortOrder),
    );
  }
  for (const pendingTask of input.pendingTasks) {
    recordActivity(
      scopeKeyByProjectRef.get(projectKey(pendingTask.environmentId, pendingTask.projectId)),
      Date.parse(pendingTask.createdAt),
    );
  }

  return Arr.sort(
    input.scopes,
    Order.mapInput(
      Order.Struct({
        timestamp: Order.flip(Order.Number),
        title: Order.String,
        key: Order.String,
      }),
      (scope: HomeProjectScope) => ({
        timestamp:
          latestActivityByScope.get(scope.key) ??
          Math.max(
            ...scope.projects.map((project) =>
              getProjectSortTimestamp(project, input.projectSortOrder),
            ),
          ),
        title: scope.title,
        key: scope.key,
      }),
    ),
  );
}

/** Home's project order across every environment, in the shape `sortProjectsByGroupOrder` takes. */
export function homeProjectGroupOrder(
  input: {
    readonly projects: ReadonlyArray<EnvironmentProject>;
    readonly threads: ReadonlyArray<EnvironmentThreadShell>;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
  resolve: M = mSource,
) {
  return sortHomeProjectScopes({
    scopes: buildHomeProjectScopes(
      {
        projects: input.projects,
        environmentId: null,
        projectGroupingMode: input.projectGroupingMode,
      },
      resolve,
    ),
    threads: input.threads,
    pendingTasks: [],
    projectSortOrder: "updated_at",
  }).map((scope) => ({
    memberProjectRefs: scope.projectRefs,
    pinned: scope.pinned,
    archived: scope.archived,
  }));
}

/** Boring-mode folder scopes in activity order with archived projects last. */
export function buildBoringProjectFolderScopes(input: {
  readonly projectScopes: ReadonlyArray<HomeProjectScope>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  /** The project filter's listed scopes, or null for every project. */
  readonly filterScopes: ReadonlyArray<HomeProjectScope> | null;
}): ReadonlyArray<HomeProjectScope> {
  if (input.filterScopes?.length === 1) return input.filterScopes;
  const sorted = sortHomeProjectScopes({
    scopes: input.filterScopes ?? input.projectScopes,
    threads: input.threads,
    pendingTasks: [],
    projectSortOrder: "updated_at",
  });
  return [...pickableProjectGroups(sorted), ...sorted.filter((scope) => scope.archived)];
}

/** Convert boring-mode folder scopes into `buildThreadListItems` folder groups. */
export function toProjectFolderGroups(
  scopes: ReadonlyArray<HomeProjectScope>,
  filterActive: boolean,
) {
  return scopes.map((scope) => ({
    key: scope.key,
    memberProjectRefs: scope.projectRefs,
    keepEmpty: filterActive || (scope.pinned && !scope.archived),
  }));
}

/** Target project for a folder's `+` button, preferring the open thread's checkout when eligible. */
export function resolveProjectFolderNewThreadProject(input: {
  readonly scope: HomeProjectScope;
  readonly preferredProjectRef?: ScopedProjectRef | null | undefined;
  readonly canOperate: (environmentId: EnvironmentId) => boolean;
}): EnvironmentProject | undefined {
  if (input.scope.archived) return undefined;
  const eligible = (project: EnvironmentProject) =>
    !project.isScratch && project.archivedAt == null && input.canOperate(project.environmentId);
  const preferred = input.preferredProjectRef;
  return (
    (preferred
      ? input.scope.projects.find(
          (project) =>
            project.environmentId === preferred.environmentId &&
            project.id === preferred.projectId &&
            eligible(project),
        )
      : undefined) ?? [input.scope.representative, ...input.scope.projects].find(eligible)
  );
}
