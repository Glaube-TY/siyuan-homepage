<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { WidgetsSettingsState, WidgetsSettingsActions, DocPreviewMode, ComponentSectionsNavAlign } from '../types';
    import SettingSection from '@/libs/components/SettingSection.svelte';
    import SettingRow from '@/libs/components/SettingRow.svelte';

    const { t } = useI18n();

    interface Props {
        state: WidgetsSettingsState;
        actions: WidgetsSettingsActions;
    }

    let { state, actions }: Props = $props();

    const navAlignOptions: { value: ComponentSectionsNavAlign; label: string }[] = [
        { value: "left", label: t("settings.left") },
        { value: "center", label: t("settings.center") },
        { value: "right", label: t("settings.right") },
    ];
</script>

<SettingSection title={t("settings.widgetLayout")}>
    <SettingRow settingId="homepage.widgets.columns" title={t("settings.widgetsPerRow")} description={t("settings.setTheNumberOfWidgetsPerRow")}>
        <input
            type="number"
            class="control-sm"
            value={state.widgetLayoutNumber}
            oninput={(e) => actions.onWidgetLayoutNumberChange(Number((e.currentTarget as HTMLInputElement).value))}
        />
    </SettingRow>
    <SettingRow settingId="homepage.widgets.gap" title={t("settings.widgetSpacing")} description={t("settings.setTheSpaceBetweenWidgetsInRem")}>
        <input
            type="number"
            class="control-sm"
            step="0.1"
            value={state.widgetGap}
            oninput={(e) => actions.onWidgetGapChange(Number((e.currentTarget as HTMLInputElement).value))}
        />
    </SettingRow>
</SettingSection>

<SettingSection title={t("shell.widgetSections")} premium>
    <SettingRow
        title={t("settings.showSectionNavigation")}
        description={state.advancedEnabled
            ? t("settings.showACustomizableSectionBarAboveDesktop")
            : t("settings.ifAccessExpiresTheStandardLayoutIs")}
    >
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={state.componentSectionsEnabled}
            disabled={!state.advancedEnabled}
            onchange={(e) => actions.onComponentSectionsEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if state.componentSectionsEnabled}
        <SettingRow settingId="homepage.widgets.section-align" title={t("settings.sectionAlignment")} description={t("settings.alignTheDesktopSectionNavigation")}>
            <div class="component-section-align-control">
                {#each navAlignOptions as option}
                    <button
                        type="button"
                        class="component-section-align-button"
                        class:active={state.componentSectionsNavAlign === option.value}
                        onclick={() => actions.onComponentSectionsNavAlignChange(option.value)}
                    >
                        {option.label}
                    </button>
                {/each}
            </div>
        </SettingRow>

        <div class="component-sections-manager">
            {#each state.componentSections as section, index (section.id)}
                <div class="component-section-item">
                    <input
                        type="text"
                        class="control-full component-section-name"
                        value={section.name}
                        maxlength="60"
                        oninput={(e) => actions.onRenameComponentSection(section.id, (e.currentTarget as HTMLInputElement).value)}
                    />
                    <div class="component-section-actions">
                        <button
                            type="button"
                            class="component-section-action"
                            disabled={index === 0}
                            onclick={() => actions.onMoveComponentSectionUp(section.id)}
                        >
                            {t("settings.moveUp")}
                        </button>
                        <button
                            type="button"
                            class="component-section-action"
                            disabled={index === state.componentSections.length - 1}
                            onclick={() => actions.onMoveComponentSectionDown(section.id)}
                        >
                            {t("settings.moveDown")}
                        </button>
                        <button
                            type="button"
                            class="component-section-action danger"
                            disabled={state.componentSections.length === 0}
                            onclick={() => actions.onDeleteComponentSection(section.id)}
                        >
                            {t("common.delete")}
                        </button>
                    </div>
                </div>
            {/each}
            {#if state.componentSections.length === 0}
                <p class="component-sections-empty-hint">{t("settings.addASectionToShowSectionNavigation")}</p>
            {/if}
            <button
                type="button"
                class="component-section-add"
                onclick={actions.onAddComponentSection}
            >
                {t("settings.addSection")}
            </button>
        </div>
    {/if}
</SettingSection>

<SettingSection title={t("command.quickNotes")}>
    <SettingRow settingId="homepage.widgets.quick-notes" title={t("settings.enableQuickNotes")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={state.quickNotesEnabled}
            onchange={(e) => actions.onQuickNotesEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>

    {#if state.quickNotesEnabled}
        <SettingRow settingId="homepage.widgets.quick-notes-doc" title={t("settings.notesDestination")} description={t("settings.enterTheIdOfTheDocumentWhere")}>
            <input
                type="text"
                class="control-full"
                placeholder={t("settings.enterADocumentId")}
                value={state.quickNotesPosition}
                oninput={(e) => actions.onQuickNotesPositionChange((e.currentTarget as HTMLInputElement).value)}
            />
        </SettingRow>
        <SettingRow settingId="homepage.widgets.quick-notes-position" title={t("settings.insertPosition")} description={t("settings.chooseWhereNewNotesAreInsertedIn")}>
            <select
                class="control-md"
                value={state.quickNotesAddPosition}
                onchange={(e) => actions.onQuickNotesAddPositionChange((e.currentTarget as HTMLSelectElement).value)}
            >
                <option value="bottom">{t("settings.endOfDocument")}</option>
                <option value="top">{t("settings.startOfDocument")}</option>
            </select>
        </SettingRow>
        <SettingRow settingId="homepage.widgets.quick-notes-time" title={t("settings.addATimestamp")} description={t("settings.prefixEachNoteWithItsCreationTime")}>
            <input
                type="checkbox"
                class="b3-switch fn__flex-center"
                checked={state.quickNotesTimestampEnabled}
                onchange={(e) => actions.onQuickNotesTimestampEnabledChange((e.currentTarget as HTMLInputElement).checked)}
            />
        </SettingRow>
    {/if}
</SettingSection>

<style lang="scss">
    .component-sections-manager {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 100%;
        min-width: 0;
    }

    .component-section-item {
        display: grid;
        grid-template-columns: minmax(120px, 1fr) auto;
        gap: 8px;
        align-items: center;
        min-width: 0;
    }

    .component-section-name {
        min-width: 0;
    }

    .component-section-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        justify-content: flex-end;
    }

    .component-section-align-control {
        display: inline-flex;
        gap: 6px;
        flex-wrap: wrap;
        justify-content: flex-end;
    }

    .component-section-align-button,
    .component-section-action,
    .component-section-add {
        border: 1px solid var(--b3-border-color, rgba(127, 127, 127, 0.24));
        background: var(--b3-theme-background, #fff);
        color: var(--b3-theme-on-background, #1f2937);
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 12px;
        cursor: pointer;
    }

    .component-section-align-button.active {
        border-color: var(--b3-theme-primary, #3575f0);
        background: var(--b3-theme-primary, #3575f0);
        color: var(--b3-theme-on-primary, #fff);
    }

    .component-section-action:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }

    .component-section-action.danger {
        color: var(--b3-theme-error, #dc2626);
    }

    .component-section-add {
        align-self: flex-start;
        color: var(--b3-theme-primary, #3575f0);
    }

    .component-sections-empty-hint {
        margin: 0;
        padding: 8px 0;
        font-size: 13px;
        color: var(--b3-theme-on-surface-light, #6b7280);
    }

    @media (max-width: 620px) {
        .component-section-item {
            grid-template-columns: 1fr;
        }

        .component-section-actions {
            justify-content: flex-start;
        }
    }
</style>

<SettingSection title={t("widget.taskManPlus.title")}>
    <SettingRow settingId="homepage.widgets.task-editor" title={t("settings.enableTaskEditor")} description={t("settings.enableTaskManagerPlusFeatures")}>
        <input
            type="checkbox"
            class="b3-switch fn__flex-center"
            checked={state.taskEditorEnabled}
            onchange={(e) => actions.onTaskEditorEnabledChange((e.currentTarget as HTMLInputElement).checked)}
        />
    </SettingRow>
</SettingSection>

<SettingSection title={t("settings.documentPreview")}>
    <SettingRow settingId="homepage.widgets.preview-mode" title={t("settings.defaultPreviewMode")} description={t("settings.setTheDefaultModeForWidgetsThat")}>
        <select
            class="control-md"
            value={state.defaultDocPreviewMode}
            onchange={(e) => actions.onDefaultDocPreviewModeChange((e.currentTarget as HTMLSelectElement).value as DocPreviewMode)}
        >
            <option value="preview">{t("settings.previewMode")}</option>
            <option value="wysiwyg">{t("settings.wysiwyg")}</option>
        </select>
    </SettingRow>
</SettingSection>
