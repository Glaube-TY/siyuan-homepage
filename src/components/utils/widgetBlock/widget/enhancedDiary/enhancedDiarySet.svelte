<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import {
        DEFAULT_ENHANCED_DIARY_CONFIG,
        type EnhancedDiaryConfig,
    } from "./enhancedDiaryTypes";
    import { loadEnhancedDiaryConfig } from "./enhancedDiaryConfig";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        plugin: any;
        draftConfig?: EnhancedDiaryConfig;
    }

    let {
        plugin,
        draftConfig = $bindable<EnhancedDiaryConfig>({ ...DEFAULT_ENHANCED_DIARY_CONFIG }),
    }: Props = $props();

    let advancedEnabled = $state(false);

    onMount(() => {
        advancedEnabled = Boolean(plugin?.ADVANCED);
        if (advancedEnabled) {
            loadEnhancedDiaryConfig(plugin).then((loaded) => {
                draftConfig = loaded;
            });
        }

        const onReady = () => {
            advancedEnabled = true;
            loadEnhancedDiaryConfig(plugin).then((loaded) => {
                draftConfig = loaded;
            });
        };
        const onUnavailable = () => {
            advancedEnabled = false;
            draftConfig = { ...DEFAULT_ENHANCED_DIARY_CONFIG };
        };
        window.addEventListener("homepage-advanced-ready", onReady);
        window.addEventListener("homepage-advanced-unavailable", onUnavailable);
        return () => {
            window.removeEventListener("homepage-advanced-ready", onReady);
            window.removeEventListener("homepage-advanced-unavailable", onUnavailable);
        };
    });

    function openWorkspace(): void {
        if (!advancedEnabled) {
            showMessage(workspaceMessage("workspaces.diary.theEnhancedDiaryWorkspaceRequiresPremiumOpen"), 3000);
            return;
        }
        if (typeof plugin?.openEnhancedDiaryWorkspace === "function") {
            plugin.openEnhancedDiaryWorkspace("settings");
        }
    }
</script>

<SettingSection title={workspaceMessage("widget.enhancedDiary.title")}>
    {#if advancedEnabled}
    <SettingRow
        title={workspaceMessage("workspaces.diary.findAllSettingsInTheWorkspace")}
        description={workspaceMessage("workspaces.diary.manageNotebooksReviewRulesRolloverRemindersCalendar")}
    >
        <button type="button" class="open-workspace-btn" onclick={openWorkspace}>
            {workspaceMessage("workspaces.diary.openWorkspaceSettings")}
        </button>
    </SettingRow>
    {:else}
    <div class="lock-wrapper">
        <AdvancedFeatureLock
            title={workspaceMessage("workspaces.diary.enhancedDiarySettings")}
            subtitle={workspaceMessage("workspaces.diary.configureTheDiaryNotebookReviewRulesTemplates")}
            icon="settings"
            features={[
                workspaceMessage("workspaces.diary.chooseTheDiaryNotebookAndFirstDay"),
                workspaceMessage("workspaces.diary.reviewWindowsAndCustomTemplates"),
                workspaceMessage("workspaces.diary.manageQuickEntryCategories"),
                workspaceMessage("workspaces.diary.manageSettingsInOneWorkspace")
            ]}
            highlights={[workspaceMessage("workspaces.diary.customTemplates"), workspaceMessage("workspaces.diary.reviewRules"), workspaceMessage("workspaces.diary.syncSettings")]}
            tutorialUrl="https://glaube-ty.top/tutorials/siyuan-homepage/enhanced-diary-workbench/"
            compact
        />
    </div>
    {/if}
</SettingSection>

<style>
    .open-workspace-btn {
        border: 1px solid var(--b3-theme-primary);
        border-radius: 6px;
        background: var(--b3-theme-primary);
        color: #fff;
        padding: 6px 12px;
        font-size: 12px;
        cursor: pointer;
        white-space: nowrap;
    }

    .open-workspace-btn:hover {
        opacity: 0.88;
    }

    .lock-wrapper {
        padding: 8px 0;
    }
</style>
