<script lang="ts">
    import WorkspaceOverviewIcon, { type WorkspaceOverviewIconName } from "./WorkspaceOverviewIcon.svelte";

    interface Props {
        onCreateTask: () => void;
        onCreateRecord: () => void;
        onOpenAndAppendTemplate: () => void | Promise<void>;
        onGoProjects: () => void;
        taskManagementEnabled?: boolean;
        todayDiaryExists?: boolean;
    }
    interface Action { key: string; icon: WorkspaceOverviewIconName; title: string; run: () => void | Promise<void>; }

    let { onCreateTask, onCreateRecord, onOpenAndAppendTemplate, onGoProjects, taskManagementEnabled = true, todayDiaryExists = true }: Props = $props();
    const actions = $derived.by((): Action[] => [
        ...(taskManagementEnabled ? [{ key: "task", icon: "taskAdd" as const, title: "新建任务", run: onCreateTask }] : []),
        { key: "record", icon: "recordAdd", title: "快速记录", run: onCreateRecord },
        { key: "diary", icon: "today", title: todayDiaryExists ? "打开今日日记" : "创建今日日记", run: onOpenAndAppendTemplate },
        { key: "projects", icon: "projects", title: "项目中心", run: onGoProjects },
    ]);
</script>

<section class="wk-card quick-card">
    <h2>快速开始</h2>
    <div class="quick-grid">
        {#each actions as action (action.key)}
            <button type="button" onclick={action.run}>
                <span class="icon"><WorkspaceOverviewIcon name={action.icon} size={19} /></span>
                <strong>{action.title}</strong>
            </button>
        {/each}
    </div>
</section>

<style>
    .quick-card { min-width: 0; padding: 20px; }
    h2 { margin: 0 0 var(--wk-gap-sm); color: var(--wk-ink); font-size: var(--wk-text-lg); }
    .quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; min-width: 0; }
    button { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: var(--wk-gap-xs); align-items: center; min-width: 0; min-height: 44px; padding: 8px var(--wk-gap-xs); border: 1px solid var(--wk-border-light); border-radius: var(--wk-radius-md); background: transparent; color: var(--wk-ink); text-align: left; cursor: pointer; transition: border-color var(--wk-transition-fast), background var(--wk-transition-fast); }
    button:hover { border-color: var(--wk-primary-border); background: var(--wk-surface-hover); }
    .icon { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: var(--wk-radius-sm); background: var(--wk-primary-subtle); color: var(--wk-primary); }
    strong { min-width: 0; font-size: var(--wk-text-sm); overflow-wrap: anywhere; }
    @container (max-width: 420px) { .quick-grid { grid-template-columns: 1fr; } }
</style>
