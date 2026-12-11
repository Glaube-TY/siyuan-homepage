<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import {
        isEnhancedDiaryProjectEffectivelyActive,
        resolveEnhancedDiaryProjectTarget,
    } from "../../enhancedDiaryProjectIndex";
    import type { EnhancedDiaryProjectIndexPayload } from "../../enhancedDiaryProjectTypes";
    import WorkspaceProjectPicker from "./WorkspaceProjectPicker.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        index: EnhancedDiaryProjectIndexPayload;
        sourceTargetId: string;
        onConfirm: (destinationParentTargetId: string) => boolean | Promise<boolean>;
        onClose: () => void;
    }

    let { index, sourceTargetId, onConfirm, onClose }: Props = $props();
    let destinationParentTargetId = $state("");
    let busy = $state(false);

    const sourceTarget = $derived(resolveEnhancedDiaryProjectTarget(index, sourceTargetId));
    const sourceNode = $derived(index.nodes[sourceTargetId]);
    const moveIndex = $derived.by((): EnhancedDiaryProjectIndexPayload => {
        if (!sourceNode) return { ...index, roots: {}, nodes: {} };
        const root = index.roots[sourceNode.rootProjectId];
        const nodes = Object.fromEntries(Object.entries(index.nodes).filter(([id, node]) =>
            node.rootProjectId === sourceNode.rootProjectId &&
            id !== sourceTargetId &&
            !node.ancestorTargetIds.includes(sourceTargetId)));
        return {
            ...index,
            roots: root ? { [root.id]: root } : {},
            nodes,
        };
    });
    const selectableTargetIds = $derived.by(() => {
        if (!sourceNode) return [];
        return [sourceNode.rootProjectId, ...Object.keys(moveIndex.nodes)].filter((id) =>
            id !== sourceNode.parentTargetId && isEnhancedDiaryProjectEffectivelyActive(moveIndex, id));
    });
    const destinationTarget = $derived(resolveEnhancedDiaryProjectTarget(moveIndex, destinationParentTargetId));
    const previewPath = $derived(destinationTarget && sourceTarget
        ? [...destinationTarget.pathTitles, sourceTarget.title]
        : []);

    async function confirm(): Promise<void> {
        if (busy || !destinationParentTargetId || !selectableTargetIds.includes(destinationParentTargetId)) return;
        busy = true;
        try {
            await onConfirm(destinationParentTargetId);
        } finally {
            busy = false;
        }
    }
</script>

<div class="project-move-content">
    <section class="path-card">
        <span>{workspaceMessage("workspaces.diary.fullProjectPath")}</span>
        <strong>{sourceTarget?.pathTitles.join(" / ") || workspaceMessage("workspaces.diary.projectUnavailable")}</strong>
    </section>

    <label class="parent-picker">
        <span>{workspaceMessage("workspaces.diary.newParentProject")}</span>
        <WorkspaceProjectPicker
            index={moveIndex}
            value={destinationParentTargetId}
            allowClear={false}
            statusFilter="active"
            preserveSelected={false}
            {selectableTargetIds}
            onChange={(id) => (destinationParentTargetId = id)}
        />
    </label>

    <section class="path-card preview">
        <span>{workspaceMessage("workspaces.diary.previewNewPath")}</span>
        <strong>{previewPath.length ? previewPath.join(" / ") : workspaceMessage("workspaces.diary.selectANewParentProject")}</strong>
    </section>

    <p class="move-warning">{workspaceMessage("workspaces.diary.thisProjectItsDescendantsAndTheirContent")}</p>
    {#if selectableTargetIds.length === 0}
        <p class="empty-tip">{workspaceMessage("workspaces.diary.noParentProjectIsAvailableUnderThis")}</p>
    {/if}

    <footer>
        <button type="button" class="wk-btn wk-btn-secondary" onclick={onClose} disabled={busy}>{workspaceMessage("common.cancel")}</button>
        <button type="button" class="wk-btn wk-btn-primary" onclick={() => void confirm()} disabled={busy || !destinationParentTargetId || !selectableTargetIds.includes(destinationParentTargetId)}>
            {busy ? workspaceMessage("workspaces.diary.moving") : workspaceMessage("workspaces.diary.confirmMove")}
        </button>
    </footer>
</div>

<style>
    .project-move-content { width: 100%; box-sizing: border-box; padding: 18px 20px 0; display: grid; gap: 14px; }
    .path-card, .parent-picker { display: grid; gap: 6px; min-width: 0; }
    .path-card { border: 1px solid var(--wk-border); border-radius: 9px; padding: 10px 12px; background: var(--wk-background); }
    .path-card span, .parent-picker > span { color: var(--wk-ink-muted); font-size: 12px; }
    .path-card strong { color: var(--wk-ink-secondary); overflow-wrap: anywhere; line-height: 1.55; }
    .preview { border-color: color-mix(in srgb, var(--wk-primary) 35%, var(--wk-border)); }
    .move-warning, .empty-tip { margin: 0; border-radius: 8px; padding: 10px 12px; color: var(--wk-ink-secondary); line-height: 1.6; font-size: 13px; }
    .move-warning { background: color-mix(in srgb, var(--wk-primary) 8%, transparent); }
    .empty-tip { background: var(--wk-background); color: var(--wk-ink-muted); }
    footer { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin: 2px -20px 0; padding: 14px 20px 16px; border-top: 1px solid var(--wk-border); background: var(--wk-surface); }
    footer .wk-btn { min-height: 32px; }
</style>
