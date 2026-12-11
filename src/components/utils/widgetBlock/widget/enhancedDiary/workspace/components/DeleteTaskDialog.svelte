<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import type { EnhancedDiaryWorkspaceTask } from "../enhancedDiaryWorkspaceTaskService";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        task: EnhancedDiaryWorkspaceTask;
        onSelect: (mode: "log" | "delete") => void | Promise<void>;
        onClose: () => void;
    }

    let { task, onSelect, onClose }: Props = $props();
</script>

<div class="delete-task-content">
    <p>{workspaceMessage("workspaces.diary.theTaskWillDisappearFromTheWorkspace")}</p>
    <div class="task-name">{task.taskname}</div>
    <footer>
        <button type="button" onclick={onClose}>{workspaceMessage("common.cancel")}</button>
        <button type="button" onclick={() => onSelect("log")}>{workspaceMessage("workspaces.diary.deleteAndKeepAnEntry")}</button>
        <button type="button" class="danger" onclick={() => onSelect("delete")}>{workspaceMessage("workspaces.diary.deleteTask")}</button>
    </footer>
</div>

<style>
    .delete-task-content {
        width: 100%;
        box-sizing: border-box;
        padding: 18px 20px 0;
        max-height: min(72vh, 620px);
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }

    p {
        margin: 0 0 14px;
        line-height: 1.6;
        font-size: 13px;
        color: var(--wk-ink);
        opacity: 0.72;
    }

    .task-name {
        border: 1px solid var(--wk-border);
        border-radius: 8px;
        background: var(--wk-surface);
        padding: 10px 12px;
        margin-bottom: 18px;
        font-weight: 600;
        font-size: 13px;
        max-height: min(48vh, 420px);
        overflow: auto;
    }

    footer {
        display: flex;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;
        margin: 16px -20px 0;
        padding: 14px 20px 16px;
        border-top: 1px solid var(--wk-border);
        background: var(--wk-surface);
        position: sticky;
        bottom: 0;
    }

    button {
        border: 1px solid var(--wk-border);
        border-radius: 7px;
        background: var(--wk-surface);
        color: var(--wk-ink-secondary);
        padding: 7px 14px;
        font-size: 13px;
        cursor: pointer;
        transition: border-color 0.1s, color 0.1s;
    }

    button:hover {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .danger {
        border-color: color-mix(in srgb, var(--wk-error) 8%, transparent);
        color: var(--wk-error);
        background: color-mix(in srgb, var(--wk-error) 8%, transparent);
    }

    .danger:hover {
        border-color: var(--wk-error);
        background: color-mix(in srgb, var(--wk-error) 8%, transparent);
        color: var(--wk-error);
    }
</style>
