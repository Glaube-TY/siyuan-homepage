<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import type { MobileHomepageSection, MobileSectionOperation } from "./mobileSectionLayout";

    const { t } = useI18n();

    interface Props {
        sections: MobileHomepageSection[];
        onOperation: (operation: MobileSectionOperation) => void | Promise<void>;
        onCreate: () => void | Promise<void>;
        onClose: () => void;
    }

    let { sections, onOperation, onCreate, onClose }: Props = $props();
    let busySectionId = $state("");
    let pendingDeleteId = $state("");

    async function run(sectionId: string, operation: MobileSectionOperation): Promise<void> {
        busySectionId = sectionId;
        try {
            await onOperation(operation);
        } finally {
            if (busySectionId === sectionId) busySectionId = "";
        }
    }

    function rename(section: MobileHomepageSection, event: Event): void {
        const input = event.currentTarget as HTMLInputElement;
        const name = input.value.trim();
        if (!name) {
            input.value = section.name;
            return;
        }
        if (name === section.name) return;
        void run(section.id, { type: "rename", sectionId: section.id, name });
    }
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeSectionManager")} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-section-manager-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.manageHomepageSections")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <div class="mobile-widget-sheet-eyebrow">{t("mobile.homepageStructure")}</div>
            <h3>{t("mobile.manageSections")}</h3>
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-widget-sheet-body mobile-section-manager-body">
        <p class="mobile-section-manager-help">{t("mobile.tapASectionNameToRenameIt")}</p>
        <div class="mobile-section-list">
            {#each sections as section, index (section.id)}
                <article class="mobile-section-row">
                    <label>
                        <span class="mobile-section-name">
                            <input
                                type="text"
                                aria-label={t("mobile.sectionName")}
                                value={section.name}
                                maxlength="30"
                                disabled={busySectionId === section.id}
                                onblur={(event) => rename(section, event)}
                                onkeydown={(event) => {
                                    if (event.key === "Enter") (event.currentTarget as HTMLInputElement).blur();
                                }}
                            />
                            <SiyuanIcon name="edit" size={15} />
                        </span>
                        <small>{t("mobile.widgetCount", { count: section.widgetIds.length })}</small>
                    </label>
                    <div class="mobile-section-row-actions">
                        <button
                            type="button"
                            class="mobile-section-move-up"
                            aria-label={t("mobile.moveUp", { section: section.name })}
                            disabled={index === 0 || busySectionId === section.id}
                            onclick={() => void run(section.id, { type: "move", sectionId: section.id, direction: -1 })}
                        ><SiyuanIcon name="previous" size={15} /></button>
                        <button
                            type="button"
                            class="mobile-section-move-down"
                            aria-label={t("mobile.moveDown", { section: section.name })}
                            disabled={index === sections.length - 1 || busySectionId === section.id}
                            onclick={() => void run(section.id, { type: "move", sectionId: section.id, direction: 1 })}
                        ><SiyuanIcon name="next" size={15} /></button>
                        <button
                            type="button"
                            class="mobile-section-delete"
                            aria-label={t("mobile.delete", { section: section.name })}
                            disabled={sections.length === 1 || busySectionId === section.id}
                            onclick={() => (pendingDeleteId = section.id)}
                        ><SiyuanIcon name="delete" size={15} /></button>
                    </div>
                    {#if pendingDeleteId === section.id}
                        <div class="mobile-section-delete-confirm" role="alert">
                            <span>{t("mobile.widgetsWillMoveToTheNeighboringSection")}</span>
                            <button type="button" onclick={() => (pendingDeleteId = "")}>{t("common.cancel")}</button>
                            <button type="button" class="danger" onclick={() => {
                                pendingDeleteId = "";
                                void run(section.id, { type: "delete", sectionId: section.id });
                            }}>{t("common.delete")}</button>
                        </div>
                    {/if}
                </article>
            {/each}
        </div>
        <button class="mobile-section-add" type="button" onclick={onCreate}>
            <SiyuanIcon name="create" size={17} />
            <span>{t("mobile.newSection")}</span>
        </button>
    </div>
</div>
