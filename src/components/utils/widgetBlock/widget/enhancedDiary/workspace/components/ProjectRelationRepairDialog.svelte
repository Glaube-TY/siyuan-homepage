<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryProjectIndexPayload } from "../../enhancedDiaryProjectTypes";
    import { resolveEnhancedDiaryProjectTarget } from "../../enhancedDiaryProjectIndex";
    import type { ProjectRelationRepairMode } from "../enhancedDiaryWorkspaceProjectRelation";
    import WorkspaceProjectPicker from "./WorkspaceProjectPicker.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        index: EnhancedDiaryProjectIndexPayload;
        status: string;
        contentLabel: string;
        hiddenProjectTargetId?: string;
        visibleProjectTargetId?: string;
        projectTargetId?: string;
        onSelect: (mode: ProjectRelationRepairMode, replacementTargetId?: string) => void | Promise<void>;
        onClose: () => void;
    }

    let {
        index, status, contentLabel,
        hiddenProjectTargetId, visibleProjectTargetId, projectTargetId,
        onSelect, onClose,
    }: Props = $props();

    const hiddenTarget = $derived(resolveEnhancedDiaryProjectTarget(index, hiddenProjectTargetId));
    const visibleTarget = $derived(resolveEnhancedDiaryProjectTarget(index, visibleProjectTargetId));
    const effectiveTarget = $derived(resolveEnhancedDiaryProjectTarget(index, projectTargetId));
    const inferredTargetId = $derived.by(() => {
        if (status === "missing_hidden_relation") return visibleTarget?.id || "";
        if (status === "missing_visible_reference") return hiddenTarget?.id || "";
        if (status === "normal") return effectiveTarget?.id || "";
        if (status === "target_mismatch") return hiddenTarget?.id || "";
        return effectiveTarget?.id || hiddenTarget?.id || visibleTarget?.id || "";
    });
    let replacementTargetId = $state("");
    let initialized = $state(false);

    $effect(() => {
        if (initialized) return;
        replacementTargetId = inferredTargetId;
        initialized = true;
    });
</script>
<div class="repair-dialog">
    <p>{workspaceMessage("workspaces.diary.chooseHowToUpdateThisProjectLink")}</p>
    <dl class="relation-context">
        <div><dt>{workspaceMessage("workspaces.diary.currentContent")}</dt><dd>{contentLabel}</dd></div>
        <div><dt>{workspaceMessage("workspaces.diary.projectLink")}</dt><dd>{hiddenTarget?.pathTitles.join(" / ") || workspaceMessage("workspaces.diary.noLink")}</dd></div>
        <div><dt>{workspaceMessage("workspaces.diary.diaryReference")}</dt><dd>{visibleTarget?.pathTitles.join(" / ") || workspaceMessage("workspaces.diary.missingReference")}</dd></div>
    </dl>
    {#if status === "missing_visible_reference" || status === "target_mismatch"}
        <button type="button" class="wk-btn wk-btn-secondary" onclick={() => onSelect("restore_hidden")}>{workspaceMessage("workspaces.diary.restoreProjectLink")}</button>
    {/if}
    {#if status === "missing_hidden_relation" || status === "target_mismatch"}
        <button type="button" class="wk-btn wk-btn-secondary" onclick={() => onSelect("adopt_visible")}>{workspaceMessage("workspaces.diary.useDiaryReference")}</button>
    {/if}
    <div class="relink"><strong>{workspaceMessage("workspaces.diary.relink")}</strong><WorkspaceProjectPicker {index} value={replacementTargetId} onChange={(id) => (replacementTargetId = id)} /><button type="button" class="wk-btn wk-btn-primary" disabled={!replacementTargetId} onclick={() => onSelect("relink", replacementTargetId)}>{workspaceMessage("workspaces.diary.linkToSelectedProject")}</button></div>
    <div class="dialog-actions">
        <button type="button" class="wk-btn wk-btn-ghost danger" onclick={() => onSelect("cancel")}>{workspaceMessage("workspaces.diary.unlinkProjectAndKeepContent")}</button>
        <button type="button" class="wk-btn wk-btn-secondary" onclick={onClose}>{workspaceMessage("common.close")}</button>
    </div>
</div>
<style>
    .repair-dialog { display: grid; gap: 10px; min-width: 0; padding: 16px; color: var(--wk-ink-secondary); }
    .repair-dialog p { margin: 0 0 4px; color: var(--wk-ink-muted); }
    .repair-dialog button:disabled { opacity: .5; }
    .repair-dialog .danger { color: var(--wk-error); }
    .relink { display: grid; gap: 8px; border-top: 1px solid var(--wk-divider); padding-top: 10px; }
    .relation-context { display: grid; gap: 7px; min-width: 0; margin: 0; padding: 11px; border: 1px solid var(--wk-border); border-radius: 9px; background: var(--wk-background); }
    .relation-context div { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 8px; min-width: 0; }
    .relation-context dt { color: var(--wk-ink-muted); }
    .relation-context dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
    .dialog-actions { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
</style>
