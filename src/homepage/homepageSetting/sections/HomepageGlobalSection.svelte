<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';

    const { t } = useI18n();

    interface Props {
        tempAutoOpenHomepage: boolean;
        sidebarEnabled: boolean;
        onTempAutoOpenHomepageChange: (value: boolean) => void;
        onSidebarEnabledChange: (value: boolean) => void;
    }

    let {
        tempAutoOpenHomepage,
        sidebarEnabled,
        onTempAutoOpenHomepageChange,
        onSidebarEnabledChange
    }: Props = $props();
</script>

<SettingSection title={t("settings.nav.behavior")} hideTitle>
    <SettingRow
        title={t("settings.openHomepageOnStartup")}
        description={t("settings.openTheHomepageWhenSiyuanStarts")}
    >
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={tempAutoOpenHomepage}
            onchange={(e) => onTempAutoOpenHomepageChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    <SettingRow
        title={t("settings.enableSidebar")}
        premium
        description={t("settings.showTheHomepageSidebarOnDesktop")}
    >
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={sidebarEnabled}
            onchange={(e) => onSidebarEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
</SettingSection>
