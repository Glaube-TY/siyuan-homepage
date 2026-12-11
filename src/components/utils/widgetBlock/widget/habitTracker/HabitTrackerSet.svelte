<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  const { t: workspaceMessage } = useI18n();

  interface Props { title?: string; maxVisible?: number }
  let { title = $bindable("习惯打卡"), maxVisible = $bindable(5) }: Props = $props();
</script>

<SettingSection title={workspaceMessage("workspaces.habits.widgetDisplay")}>
  <SettingRow title={workspaceMessage("widget.latestDocs.settings.title")}>
    <input class="control-lg" type="text" bind:value={title} maxlength="40" />
  </SettingRow>
  <SettingRow title={workspaceMessage("workspaces.habits.habitsOnHomepage")}>
    <input class="control-sm" type="number" min="2" max="10" bind:value={maxVisible} />
  </SettingRow>
</SettingSection>
