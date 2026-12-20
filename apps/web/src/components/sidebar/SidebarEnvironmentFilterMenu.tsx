import type { EnvironmentId, EnvironmentMachineKind } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { NetworkIcon } from "lucide-react";

import { textDirection } from "~/textDirection";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuSeparator,
  MenuTrigger,
} from "../ui/menu";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

// Server-minted environment IDs never carry this prefix.
const ALL_ENVIRONMENTS_VALUE = "action:all";

export interface SidebarEnvironmentFilterMenuProps {
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly environmentId: EnvironmentId | null;
  readonly machineByEnvironmentId: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly onChange: (environmentId: EnvironmentId | null) => void;
}

export function SidebarEnvironmentFilterMenu({
  environments,
  environmentId,
  machineByEnvironmentId,
  onChange,
}: SidebarEnvironmentFilterMenuProps) {
  const gt = useGT();
  const selected = environments.find((environment) => environment.environmentId === environmentId);
  return (
    <Menu>
      <MenuTrigger
        render={
          <SidebarHeaderIconButton
            label={
              selected ? gt`Environment: ${{ environment: selected.label }}` : gt`All environments`
            }
          />
        }
      >
        {selected ? (
          <EnvironmentMachineIcon
            kind={machineByEnvironmentId.get(selected.environmentId) ?? "server"}
            className="size-4"
          />
        ) : (
          <NetworkIcon className="size-4" />
        )}
      </MenuTrigger>
      <MenuPopup align="start" className="max-w-[min(18rem,var(--available-width))]">
        <MenuGroup>
          <MenuGroupLabel>
            <T>Show threads from</T>
          </MenuGroupLabel>
          <MenuRadioGroup
            value={selected?.environmentId ?? ALL_ENVIRONMENTS_VALUE}
            onValueChange={(value) => {
              onChange(
                environments.find((environment) => environment.environmentId === value)
                  ?.environmentId ?? null,
              );
            }}
          >
            <MenuRadioItem value={ALL_ENVIRONMENTS_VALUE} closeOnClick>
              <span className="flex min-w-0 items-center gap-2">
                <NetworkIcon className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  <T>All environments</T>
                </span>
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
            <MenuSeparator />
            {environments.map((environment) => (
              <MenuRadioItem
                key={environment.environmentId}
                value={environment.environmentId}
                closeOnClick
              >
                <span className="flex min-w-0 items-center gap-2">
                  <EnvironmentMachineIcon
                    kind={machineByEnvironmentId.get(environment.environmentId) ?? "server"}
                    className="size-3.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate" dir={textDirection(environment.label)}>
                    {environment.label}
                  </span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
