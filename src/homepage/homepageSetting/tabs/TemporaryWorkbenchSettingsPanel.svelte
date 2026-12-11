<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { onMount } from "svelte";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import { confirmDialogBoolean, safeConfirmContent } from "@/libs/dialog";
  import { openTemporaryWorkbenchDialog } from "@/features/kb/components/common/open-temporary-workbench-dialog";
  import {
    deleteTemporaryWorkbench,
    listTemporaryWorkbenches,
    type TemporaryWorkbenchIndexEntry,
  } from "@/features/kb/services/agent-workbench/tools/homepage/temporary-workbench-store";

  let items = $state<TemporaryWorkbenchIndexEntry[]>([]);
  let loading = $state(true);
  let error = $state("");

  const totalBytes = $derived(items.reduce((sum, item) => sum + item.bytes, 0));

  function formatDate(timestamp: number): string {
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).format(timestamp);
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  }

  async function refresh(): Promise<void> {
    loading = true;
    error = "";
    try {
      items = await listTemporaryWorkbenches();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      loading = false;
    }
  }

  async function remove(item: TemporaryWorkbenchIndexEntry): Promise<void> {
    const usageText = item.usages.length > 0
      ? translate("ai.settings.usedByLocationsThoseLinksWillBecomeUnavailable", { value: String(item.usages.length) })
      : translate("ai.settings.thereAreNoLinksToThisWorkbench");
    const confirmed = await confirmDialogBoolean({
      title: translate("shell.feedback.deleteTemporaryWorkbench"),
      content: safeConfirmContent(translate("ai.settings.delete", { value: String(item.title), detail: String(usageText) })),
    });
    if (!confirmed) return;
    try {
      await deleteTemporaryWorkbench(item.id);
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  onMount(() => void refresh());
</script>

<section class="workbench-manager" aria-labelledby="temporary-workbench-heading">
  <header class="manager-header">
    <div>
      <h3 id="temporary-workbench-heading">{translate("settings.nav.aiKnowledgeBase.workbenches")}</h3>
      <p>{translate("shell.feedback.manageWorkbenchesFromAllAgentEntryPointsChatAndThe")}</p>
    </div>
    <div class="manager-tools">
      <div class="manager-summary" aria-label={translate("shell.feedback.storageOverview")}>
        <strong>{items.length}</strong><span>{translate("shell.feedback.workbenches")}</span>
        <strong>{formatBytes(totalBytes)}</strong><span>{translate("shell.feedback.storageUsed")}</span>
      </div>
      <button type="button" class="icon-action" title={translate("ai.memory.refreshList")} aria-label={translate("shell.feedback.refreshWorkbenches")} disabled={loading} onclick={() => void refresh()}>
        <SiyuanIcon name="iconRefresh" size={14} />
      </button>
    </div>
  </header>

  {#if error}
    <div class="manager-state error" role="alert">{error}</div>
  {:else if loading}
    <div class="manager-state">{translate("shell.feedback.loadingTemporaryWorkbenches")}</div>
  {:else if items.length === 0}
    <div class="manager-empty">
      <SiyuanIcon name="iconNotebrain" size={24} />
      <strong>{translate("shell.feedback.noTemporaryWorkbenchesYet")}</strong>
      <span>{translate("shell.feedback.workbenchesAppearHereWhenAnAgentCreatesThem")}</span>
    </div>
  {:else}
    <div class="workbench-list">
      {#each items as item (item.id)}
        <article class="workbench-row">
          <div class="workbench-icon"><SiyuanIcon name="iconNotebrain" size={17} /></div>
          <div class="workbench-main">
            <strong>{item.title}</strong>
            <div class="workbench-meta">
              <span>{formatDate(item.createdAt)}</span>
              <span>{translate("workspaces.diary.source")}{item.source.label}</span>
              <span>{formatBytes(item.bytes)}</span>
            </div>
            <div class="workbench-usage">
              {#if item.usages.length > 0}
                {translate("shell.feedback.usedIn")} {item.usages.length} {translate("shell.feedback.places")}
                {#each item.usages.slice(0, 2) as usage}
                  <span class="usage-chip">{usage.label}</span>
                {/each}
              {:else}
                <span class="unused">{translate("shell.feedback.unusedAndSafeToRemove")}</span>
              {/if}
            </div>
          </div>
          <div class="workbench-actions">
            <button type="button" class="b3-button b3-button--small b3-button--outline" onclick={() => void openTemporaryWorkbenchDialog(item.id)}>{translate("settings.open")}</button>
            <button type="button" class="icon-action danger" title={translate("shell.feedback.deleteWorkbench")} aria-label={translate("shell.feedback.deleteWorkbench2", { title: (item.title) ?? "" })} onclick={() => void remove(item)}>
              <SiyuanIcon name="iconTrashcan" size={14} />
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<style>
  .workbench-manager { display: grid; gap: 14px; }
  .manager-header {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
    padding: 16px; border: 1px solid var(--b3-border-color); border-radius: 10px;
    background: color-mix(in srgb, var(--b3-theme-primary) 5%, var(--b3-theme-surface));
  }
  .manager-header h3 { margin: 0 0 5px; font-size: 15px; color: var(--b3-theme-on-surface); }
  .manager-header p { max-width: 560px; margin: 0; color: var(--b3-theme-on-surface-light); font-size: 12px; line-height: 1.55; }
  .manager-summary { display: grid; grid-template-columns: auto auto; flex: 0 0 auto; gap: 2px 8px; font-size: 11px; color: var(--b3-theme-on-surface-light); }
  .manager-tools { display: flex; flex: 0 0 auto; align-items: center; gap: 9px; }
  .manager-summary strong { color: var(--b3-theme-on-surface); text-align: right; }
  .manager-state, .manager-empty { padding: 24px; border: 1px dashed var(--b3-border-color); border-radius: 10px; text-align: center; color: var(--b3-theme-on-surface-light); }
  .manager-state.error { color: var(--b3-theme-error); }
  .manager-empty { display: grid; justify-items: center; gap: 6px; }
  .manager-empty strong { color: var(--b3-theme-on-surface); }
  .workbench-list { display: grid; gap: 8px; }
  .workbench-row { display: flex; align-items: center; gap: 11px; padding: 11px; border: 1px solid var(--b3-border-color); border-radius: 9px; background: var(--b3-theme-surface); }
  .workbench-icon { display: grid; flex: 0 0 34px; width: 34px; height: 34px; place-items: center; border-radius: 8px; background: var(--b3-theme-background-light); color: var(--b3-theme-primary); }
  .workbench-main { display: grid; flex: 1; min-width: 0; gap: 4px; }
  .workbench-main > strong { overflow: hidden; color: var(--b3-theme-on-surface); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
  .workbench-meta, .workbench-usage { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 10px; color: var(--b3-theme-on-surface-light); font-size: 11px; }
  .usage-chip { padding: 1px 6px; border-radius: 999px; background: var(--b3-theme-background-light); color: var(--b3-theme-on-surface); }
  .unused { color: var(--b3-card-success-color, #2f7d4f); }
  .workbench-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 6px; }
  .icon-action { display: grid; width: 32px; height: 32px; place-items: center; border: 1px solid var(--b3-border-color); border-radius: 7px; background: transparent; color: var(--b3-theme-on-surface-light); cursor: pointer; }
  .icon-action.danger:hover, .icon-action.danger:focus-visible { border-color: var(--b3-theme-error); color: var(--b3-theme-error); outline: none; }
  @media (max-width: 620px) {
    .manager-header { display: grid; }
    .manager-tools, .manager-summary { width: fit-content; }
    .workbench-row { align-items: flex-start; }
    .workbench-icon { display: none; }
    .workbench-actions { flex-direction: column; }
  }
</style>
