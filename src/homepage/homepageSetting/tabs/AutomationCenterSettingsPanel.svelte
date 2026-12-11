<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { mount, onMount } from "svelte";
  import { showMessage } from "siyuan";
  import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
  import type { AutomationJobDefinition, AutomationJobState, AutomationRunRecord } from "@/features/agent-platform/automation/automation-job-contract";
  import { AUTOMATION_JOBS_CHANGED_EVENT, automationJobStore } from "@/features/agent-platform/automation/automation-job-store";
  import { AUTOMATION_RUNTIME_CHANGED_EVENT } from "@/features/agent-platform/automation/automation-runtime";
  import { requestAutomationRunNow } from "@/features/agent-platform/automation/automation-control";
  import { decodeAutomationRobotRoute } from "@/features/agent-platform/automation/automation-robot-route";
  import { confirmDialogBoolean, safeConfirmContent, svelteDialog } from "@/libs/dialog";
  import { mapWithConcurrency } from "@/utils/async/mapWithConcurrency";
  import AutomationJobEditor from "./AutomationJobEditor.svelte";

  type Kind = "agent" | "monitor";
  interface Row { job: AutomationJobDefinition; state?: AutomationJobState }

  let rows = $state<Row[]>([]);
  let runs = $state<AutomationRunRecord[]>([]);
  let loading = $state(true);
  let error = $state("");
  let view = $state<"jobs" | "runs">("jobs");
  let filter = $state<"all" | Kind>("all");
  const visibleRows = $derived(rows.filter((row) => filter === "all" || row.job.task.kind === filter));
  const enabledCount = $derived(rows.filter((row) => row.job.enabled).length);
  const failedCount = $derived(rows.filter((row) => row.state?.status === "failed" || row.state?.status === "blocked").length);
  const AUTOMATION_PANEL_READ_CONCURRENCY = 4;
  let destroyed = false;
  let refreshGeneration = 0;
  let refreshInFlight: Promise<void> | null = null;
  let refreshRequested = false;
  let refreshScheduled = false;

  function formatDate(timestamp?: number): string {
    return timestamp ? new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(timestamp) : "—";
  }
  function statusLabel(job: AutomationJobDefinition, state?: AutomationJobState): string {
    if (state?.status === "idle" && job.trigger.kind === "once" && state.lastCompletedAt) return translate("workspaces.habits.completed");
    return ({ idle: translate("ai.automation.waiting"), queued: translate("ai.automation.queued2"), running: translate("ai.automation.running2"), paused: translate("mobile.music.paused"), blocked: translate("ai.automation.blocked"), failed: translate("ai.automation.lastRunFailed") } as Record<string, string>)[state?.status ?? "idle"] ?? translate("ai.automation.waiting");
  }
  function kindLabel(value: Kind): string { return value === "agent" ? translate("ai.automation.scheduledAgent") : translate("ai.automation.heartbeat"); }
  function targetLabel(job: AutomationJobDefinition): string {
    const target = job.output.replyTarget;
    if (!target) return translate("ai.automation.runHistoryOnly");
    if (target.kind === "kb-conversation") return translate("ai.automation.localAiConversation");
    try {
      const route = decodeAutomationRobotRoute(target.routeRef);
      return translate("ai.automation.conversation2", { value: String(route.provider === "wechat" ? "微信" : route.provider === "feishu" ? "飞书" : route.provider === "qq" ? "QQ" : "机器人") });
    } catch { return translate("ai.automation.robotConversation"); }
  }

  function scheduleRefreshIfIdle(): void {
    if (destroyed) return;
    if (refreshInFlight || refreshScheduled) return;
    refreshScheduled = true;
    queueMicrotask(() => {
      refreshScheduled = false;
      if (!destroyed) void refresh();
    });
  }

  function requestRefresh(): void {
    if (destroyed) return;
    refreshGeneration += 1;
    refreshRequested = true;
    scheduleRefreshIfIdle();
  }

  async function refresh(): Promise<void> {
    if (destroyed) return;
    if (refreshInFlight) return refreshInFlight;
    const generation = refreshGeneration;
    refreshRequested = false;
    loading = true;
    error = "";
    const request = (async (): Promise<void> => {
      try {
        const jobs = await automationJobStore.listJobs();
        const [nextRows, nextRuns] = await Promise.all([
          mapWithConcurrency(
            jobs,
            AUTOMATION_PANEL_READ_CONCURRENCY,
            async (job) => ({ job, state: await automationJobStore.getState(job.jobId) }),
          ),
          automationJobStore.listRecentRuns(50),
        ]);
        if (destroyed || generation !== refreshGeneration) return;
        rows = nextRows;
        runs = nextRuns;
      } catch (cause) {
        if (destroyed || generation !== refreshGeneration) return;
        error = cause instanceof Error ? cause.message : String(cause);
      } finally {
        if (!destroyed && generation === refreshGeneration) loading = false;
      }
    })();
    refreshInFlight = request;
    try {
      await request;
    } finally {
      if (refreshInFlight !== request) return;
      refreshInFlight = null;
      if (!destroyed && refreshRequested) scheduleRefreshIfIdle();
    }
  }

  function openEditor(job?: AutomationJobDefinition, copyFrom?: AutomationJobDefinition): void {
    let close = () => {};
    const result = svelteDialog({
      title: job ? translate("ai.automation.editAutomationJob") : copyFrom ? translate("ai.automation.copyAutomationJob") : translate("ai.automation.newAutomationJob"),
      width: "min(920px, calc(100vw - 32px))",
      height: "min(720px, calc(100vh - 48px))",
      constructor: (container) => mount(AutomationJobEditor, {
        target: container,
        props: { job, copyFrom, onCancel: () => close(), onSaved: () => close() },
      }),
    });
    close = result.close;
    result.dialog.element.classList.add("automation-job-editor-dialog-host");
  }

  async function toggle(row: Row): Promise<void> {
    const job = row.job;
    await automationJobStore.saveJob({ ...job, revision: job.revision + 1, enabled: !job.enabled, updatedAt: Date.now() }, job.revision);
  }
  async function remove(row: Row): Promise<void> {
    if (!await confirmDialogBoolean({ title: translate("ai.automation.deleteAutomationJob"), content: safeConfirmContent(translate("ai.automation.deleteRunHistoryIsKept", { value: String(row.job.name) })) })) return;
    await automationJobStore.deleteJob(row.job.jobId, row.job.revision);
  }
  async function runNow(row: Row): Promise<void> {
    try {
      await requestAutomationRunNow(row.job.jobId);
      showMessage(translate("ai.automation.queued", { name: (row.job.name) ?? "" }), 2500);
      requestRefresh();
    } catch (cause) { error = cause instanceof Error ? cause.message : String(cause); }
  }
  function onChanged(): void { requestRefresh(); }

  onMount(() => {
    destroyed = false;
    requestRefresh();
    window.addEventListener(AUTOMATION_JOBS_CHANGED_EVENT, onChanged);
    window.addEventListener(AUTOMATION_RUNTIME_CHANGED_EVENT, onChanged);
    return () => {
      destroyed = true;
      refreshGeneration += 1;
      refreshRequested = false;
      refreshScheduled = false;
      window.removeEventListener(AUTOMATION_JOBS_CHANGED_EVENT, onChanged);
      window.removeEventListener(AUTOMATION_RUNTIME_CHANGED_EVENT, onChanged);
    };
  });
</script>

<section class="automation-center" aria-labelledby="automation-heading">
  <header class="center-header">
    <h3 id="automation-heading">{translate("ai.automation.agentAutomation")}</h3>
    <div class="header-actions"><button type="button" class="icon-button" aria-label={translate("ai.automation.refreshAutomation")} title={translate("widget.news.refresh")} onclick={() => requestRefresh()}><SiyuanIcon name="iconRefresh" size={15} /></button><button type="button" class="b3-button b3-button--small" onclick={() => openEditor()}>{translate("workspaces.diary.newTask")}</button></div>
  </header>
  <div class="summary-strip" aria-label={translate("ai.automation.automationOverview")}><span><strong>{rows.length}</strong> {translate("ai.automation.allJobs")}</span><span><strong>{enabledCount}</strong> {translate("notifications.center.enabled")}</span><span class:error-text={failedCount > 0}><strong>{failedCount}</strong> {translate("ai.automation.needsAttention")}</span></div>
  <div class="view-tabs"><button type="button" class:active={view === "jobs"} onclick={() => view = "jobs"}>{translate("widget.time.task")}</button><button type="button" class:active={view === "runs"} onclick={() => view = "runs"}>{translate("ai.automation.runHistory")}</button></div>
  {#if error}<div class="state error" role="alert">{error}</div>{/if}
  {#if view === "jobs"}
    <div class="filter-row">{#each [["all", translate("mobile.all")], ["agent", translate("ai.automation.scheduledAgent")], ["monitor", translate("ai.automation.heartbeat")]] as item}<button type="button" class:active={filter === item[0]} onclick={() => filter = item[0] as typeof filter}>{item[1]}</button>{/each}</div>
    {#if loading}<div class="state">{translate("ai.automation.loadingAutomationJobs")}</div>{:else if visibleRows.length === 0}<div class="state empty">{translate("widget.tasks.noTasks")}</div>{:else}<div class="job-list">
      {#each visibleRows as row (row.job.jobId)}<article class="job-row"><div class="job-marker" data-kind={row.job.task.kind}></div><div class="job-main"><div class="job-title"><strong>{row.job.name}</strong><span>{kindLabel(row.job.task.kind)}</span><span class:danger={row.state?.status === "failed" || row.state?.status === "blocked"}>{row.job.enabled ? statusLabel(row.job, row.state) : translate("notifications.center.disabled")}</span></div><div class="job-meta"><span>{translate("ai.automation.result")}{targetLabel(row.job)}</span><span>{translate("ai.automation.next")}{formatDate(row.state?.nextRunAt)}</span><span>{translate("ai.automation.lastRun")}{formatDate(row.state?.lastCompletedAt)}</span>{#if (row.state?.consecutiveFailures ?? 0) > 0}<span class="danger">{translate("ai.automation.failed")}{row.state?.consecutiveFailures}</span>{/if}</div></div><div class="job-actions"><button type="button" class="run-button" onclick={() => void runNow(row)}><SiyuanIcon name="iconPlay" size={13} />{translate("ai.automation.runOnce")}</button><button type="button" title={translate("workspaces.habits.edit")} aria-label={translate("ai.automation.edit", { name: (row.job.name) ?? "" })} onclick={() => openEditor(row.job)}><SiyuanIcon name="iconEdit" size={14} /></button><button type="button" title={translate("ai.chat.copy")} aria-label={translate("ai.automation.copy", { name: (row.job.name) ?? "" })} onclick={() => openEditor(undefined, row.job)}><SiyuanIcon name="iconCopy" size={14} /></button><button type="button" title={row.job.enabled ? translate("widget.time.pause") : translate("notifications.center.enable")} aria-label={`${row.job.enabled ? translate("widget.time.pause") : translate("notifications.center.enable")} ${row.job.name}`} onclick={() => void toggle(row)}><SiyuanIcon name={row.job.enabled ? "iconPause" : "iconPlay"} size={14} /></button><button type="button" title={translate("common.delete")} aria-label={translate("ai.automation.delete", { name: (row.job.name) ?? "" })} onclick={() => void remove(row)}><SiyuanIcon name="iconTrashcan" size={14} /></button></div></article>{/each}
    </div>{/if}
  {:else}
    {#if loading}<div class="state">{translate("ai.automation.loadingRunHistory")}</div>{:else if runs.length === 0}<div class="state empty">{translate("ai.automation.noRecords")}</div>{:else}<div class="run-list">{#each runs as run (run.runId)}<article class="run-row"><span class="run-status" data-status={run.status}>{run.status === "succeeded" ? translate("notifications.center.cleared") : run.status === "failed" ? translate("notifications.center.delivery.failed") : run.status === "skipped" ? translate("ai.automation.noChange") : run.status}</span><div><strong>{rows.find((row) => row.job.jobId === run.jobId)?.job.name ?? run.jobId}</strong><p>{run.result?.summary ?? run.error?.message ?? translate("ai.automation.running")}</p><small>{run.startedAt && run.completedAt ? `${Math.max(0, run.completedAt - run.startedAt)}ms` : ""}{run.usage ? ` · ${run.usage.totalTokens} tokens` : ""}{run.delivery ? translate("ai.automation.delivery", { value: (run.delivery.status === "succeeded" ? translate("ai.automation.succeeded") : translate("ai.automation.failed2", { value: String(run.delivery.error ?? "未知错误") })) ?? "" }) : translate("ai.automation.deliveryNotConfigured")}</small></div><time>{formatDate(run.updatedAt)}</time></article>{/each}</div>{/if}
  {/if}
</section>

<style>
  .automation-center{display:flex;flex-direction:column;gap:12px;color:var(--b3-theme-on-surface)}.center-header,.header-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.center-header h3{margin:0;font-size:16px}.icon-button,.job-actions button{display:flex;align-items:center;justify-content:center;gap:5px;min-width:32px;height:32px;padding:0 8px;border:1px solid var(--b3-border-color);border-radius:7px;background:var(--b3-theme-surface);color:var(--b3-theme-on-surface);cursor:pointer}.icon-button{padding:0}.summary-strip{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--b3-border-color);border-radius:8px;overflow:hidden;background:color-mix(in srgb,var(--b3-theme-primary) 4%,var(--b3-theme-surface))}.summary-strip span{display:flex;align-items:baseline;gap:6px;padding:10px 12px;font-size:12px;border-right:1px solid var(--b3-border-color)}.summary-strip span:last-child{border:0}.summary-strip strong{font-size:18px}.error-text,.danger{color:var(--b3-theme-error)!important}.view-tabs,.filter-row{display:flex;gap:4px}.view-tabs{border-bottom:1px solid var(--b3-border-color)}.view-tabs button,.filter-row button{border:0;background:transparent;color:var(--b3-theme-on-surface-light);cursor:pointer;padding:7px 10px;border-radius:6px}.view-tabs button.active{color:var(--b3-theme-primary);box-shadow:inset 0 -2px var(--b3-theme-primary);border-radius:0}.filter-row button.active{background:color-mix(in srgb,var(--b3-theme-primary) 12%,transparent);color:var(--b3-theme-primary)}.job-list,.run-list{display:flex;flex-direction:column;border:1px solid var(--b3-border-color);border-radius:9px;overflow:hidden}.job-row,.run-row{display:flex;align-items:center;gap:11px;min-height:56px;padding:10px;border-bottom:1px solid var(--b3-border-color);background:var(--b3-theme-surface)}.job-row:last-child,.run-row:last-child{border:0}.job-marker{width:4px;align-self:stretch;border-radius:4px;background:#7c5cff}.job-marker[data-kind="monitor"]{background:#e29b35}.job-main{min-width:0;flex:1}.job-title,.job-meta{display:flex;align-items:center;gap:8px}.job-title span,.job-meta{font-size:11px;color:var(--b3-theme-on-surface-light)}.job-meta{margin-top:6px;flex-wrap:wrap}.job-actions{display:flex;gap:5px}.job-actions button:not(.run-button){width:30px;padding:0}.job-actions .run-button{color:var(--b3-theme-primary);white-space:nowrap}.job-actions button:hover,.icon-button:hover{border-color:var(--b3-theme-primary);color:var(--b3-theme-primary)}.run-row{align-items:flex-start}.run-row>div{min-width:0;flex:1}.run-row p{margin:4px 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--b3-theme-on-surface-light);font-size:12px}.run-row small,.run-row time{font-size:11px;color:var(--b3-theme-on-surface-light)}.run-status{min-width:48px;padding:3px 5px;border-radius:5px;text-align:center;font-size:11px;background:var(--b3-theme-surface-light)}.run-status[data-status="succeeded"]{color:#24924a;background:color-mix(in srgb,#24924a 12%,transparent)}.run-status[data-status="failed"]{color:var(--b3-theme-error);background:color-mix(in srgb,var(--b3-theme-error) 10%,transparent)}.state{padding:24px;text-align:center;border:1px dashed var(--b3-border-color);border-radius:8px;color:var(--b3-theme-on-surface-light);font-size:12px}.state.error{color:var(--b3-theme-error)}
  @media(max-width:760px){.summary-strip{grid-template-columns:1fr}.summary-strip span{border-right:0;border-bottom:1px solid var(--b3-border-color)}.job-row{align-items:flex-start}.job-actions{display:grid;grid-template-columns:repeat(3,auto)}.job-actions .run-button{grid-column:1/-1}}
</style>
