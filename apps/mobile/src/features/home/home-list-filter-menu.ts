import { orderPinnedEnvironmentsFirst } from "@t3tools/client-runtime/state/presentation";
import type { ProjectFilterMode } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";

import { mSource, msg } from "gt-react-native";

import { ENVIRONMENT_MACHINE_SYMBOLS } from "../../components/EnvironmentMachineSymbol";
import type { AppBarMenuItem } from "../../components/ui/AppBar.types";
import type { MessageResolver } from "../../i18n/messages";
import type { WorkspaceEnvironment } from "../../state/workspaceModel";
import type { HomeProjectFilter } from "./homeThreadList";

export interface HomeListFilterMenuEnvironment {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly icon: (typeof ENVIRONMENT_MACHINE_SYMBOLS)[EnvironmentMachineKind];
}

export function homeListFilterEnvironments(
  environments: ReadonlyArray<WorkspaceEnvironment>,
  machineByEnvironmentId: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>,
) {
  return orderPinnedEnvironmentsFirst(
    Arr.sort(
      environments
        .filter((environment) => environment.isEnabled)
        .map((environment) => ({
          environmentId: environment.environmentId,
          label: environment.environmentLabel,
          icon: ENVIRONMENT_MACHINE_SYMBOLS[
            machineByEnvironmentId.get(environment.environmentId) ?? "server"
          ],
          connectionState: environment.connectionState,
          isPinned: environment.isPinned,
        })),
      Order.mapInput(Order.String, (environment: { readonly label: string }) => environment.label),
    ),
    (environment) => environment.isPinned,
  );
}

export interface HomeListFilterMenuProject {
  readonly key: string;
  readonly label: string;
}

export interface HomeProjectFilterControls {
  readonly filter: HomeProjectFilter;
  readonly onModeChange: (mode: ProjectFilterMode) => void;
  readonly onKeysChange: (keys: ReadonlyArray<string>) => void;
}

/** A project row toggles it in the active mode; the mode keeps its own projects. */
export function buildHomeProjectFilterMenuItems(
  projects: ReadonlyArray<HomeListFilterMenuProject>,
  controls: HomeProjectFilterControls,
  resolve: MessageResolver = mSource,
): AppBarMenuItem[] {
  const { mode } = controls.filter;
  const chosenKeys = controls.filter.chosen.map((scope) => scope.key);
  return [
    {
      id: "project:all",
      title: resolve(msg("All projects")),
      selected: chosenKeys.length === 0,
      onPress: () => controls.onKeysChange([]),
    },
    {
      id: "project-mode",
      title: resolve(msg({ context: "project filter menu heading" })`Filter mode`),
      inline: true,
      items: [
        {
          id: "project-mode:show",
          title: resolve(msg("Show selected only")),
          selected: mode === "show",
          onPress: () => controls.onModeChange("show"),
        },
        {
          id: "project-mode:hide",
          title: resolve(msg("Hide selected")),
          selected: mode === "hide",
          onPress: () => controls.onModeChange("hide"),
        },
      ],
    },
    {
      id: "project-list",
      title: resolve(msg({ context: "project filter menu heading" })`Projects`),
      inline: true,
      items: projects.map((project) => ({
        id: `project:${project.key}`,
        title: project.label,
        selected: chosenKeys.includes(project.key),
        onPress: () =>
          controls.onKeysChange(
            chosenKeys.includes(project.key)
              ? chosenKeys.filter((key) => key !== project.key)
              : [...chosenKeys, project.key],
          ),
      })),
    },
  ];
}

export function homeProjectFilterLabel(
  filter: HomeProjectFilter,
  resolve: MessageResolver = mSource,
): string {
  const [first, ...rest] = filter.chosen;
  if (!first) return resolve(msg("All projects"));
  const count = filter.chosen.length;
  if (filter.mode === "hide") {
    return rest.length === 0
      ? resolve(msg`Hiding ${{ project: first.title }}`)
      : resolve(msg`Hiding ${{ count }} projects`);
  }
  return rest.length === 0 ? first.title : resolve(msg`${{ count }} projects`);
}

export function buildHomeListFilterMenuItems(
  props: {
    readonly environments: ReadonlyArray<HomeListFilterMenuEnvironment>;
    readonly projects: ReadonlyArray<HomeListFilterMenuProject>;
    readonly selectedEnvironmentId: EnvironmentId | null;
    readonly onEnvironmentChange: (environmentId: EnvironmentId | null) => void;
    readonly projectFilter: HomeProjectFilterControls;
    readonly onSelectThreads?: () => void;
  },
  resolve: MessageResolver = mSource,
): AppBarMenuItem[] {
  const items: AppBarMenuItem[] = [
    ...(props.onSelectThreads
      ? [
          {
            id: "select-threads",
            title: resolve(msg("Select threads")),
            icon: "checkmark.circle",
            onPress: props.onSelectThreads,
          },
        ]
      : []),
    {
      id: "environment",
      title: resolve(msg({ context: "filter menu heading" })`Environment`),
      items: [
        {
          id: "all-environments",
          title: resolve(msg("All environments")),
          selected: props.selectedEnvironmentId === null,
          onPress: () => props.onEnvironmentChange(null),
        },
        ...props.environments.map((environment) => ({
          id: `environment:${environment.environmentId}`,
          title: environment.label,
          icon: environment.icon,
          selected: props.selectedEnvironmentId === environment.environmentId,
          onPress: () => props.onEnvironmentChange(environment.environmentId),
        })),
      ],
    },
  ];

  if (props.projects.length > 0) {
    items.push({
      id: "project",
      title: resolve(msg({ context: "filter menu heading" })`Project`),
      items: buildHomeProjectFilterMenuItems(props.projects, props.projectFilter, resolve),
    });
  }

  return items;
}
