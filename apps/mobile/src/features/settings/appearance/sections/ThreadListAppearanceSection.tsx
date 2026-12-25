import { useGT } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { mobilePreferencesAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
import { SettingsSection } from "../../components/SettingsSection";
import { SettingsSwitchRow } from "../../components/SettingsSwitchRow";

export function ThreadListAppearanceSection() {
  const gt = useGT();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const loaded = AsyncResult.isSuccess(preferences);

  return (
    <SettingsSection title={gt`Thread list`}>
      <SettingsSwitchRow
        disabled={!loaded}
        icon="pin"
        label={gt`Pinned section headers`}
        subtitle={gt`Label the Pinned and Active threads while any thread is pinned.`}
        value={loaded && preferences.value.pinnedSectionHeadersEnabled !== false}
        onValueChange={(value) => {
          void savePreferences({ pinnedSectionHeadersEnabled: value });
        }}
      />
    </SettingsSection>
  );
}
