<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { onMount } from "svelte";
  import { getNotificationDeviceId } from "@/features/notification-center";
  import { createAutomationJobId, AUTOMATION_DEFAULT_BUDGET, type AutomationJobDefinition, type AutomationReplyTarget } from "@/features/agent-platform/automation/automation-job-contract";
  import { automationJobStore } from "@/features/agent-platform/automation/automation-job-store";
  import { encodeAutomationRobotRoute } from "@/features/agent-platform/automation/automation-robot-route";
  import { listAutomationSensors } from "@/features/agent-platform/automation/automation-sensor-registry";
  import { restoreKbChatSessions } from "@/features/kb/services/agent-workbench/storage/chat-session-facade";
  import { getNotebrainPlugin } from "@/features/kb/services/agent-workbench/storage/notebrain-plugin-storage";
  import { RobotKernelClient, getPluginKernelPort } from "@/features/robot-assistant/runtime/robot-kernel-client";
  import { RobotSettingsClient } from "@/features/robot-assistant/settings/robot-settings-client";

  type Kind = "agent" | "monitor";
  type TriggerKind = "once" | "daily" | "weekly" | "monthly" | "interval" | "sensor";
  type TargetChannel = "none" | "kb" | "robot";
  type ConversationMode = "new" | "existing";
  interface TargetOption {
    value: string;
    label: string;
    searchText: string;
    conversationId: string;
    routeRef?: string;
    updatedAt: number;
  }

  let { job: initialJob, copyFrom: initialCopy, onSaved, onCancel } = $props<{
    job?: AutomationJobDefinition;
    copyFrom?: AutomationJobDefinition;
    onSaved: () => void | Promise<void>;
    onCancel: () => void;
  }>();

  const sensors = listAutomationSensors();
  // svelte-ignore state_referenced_locally -- 弹窗实例生命周期内编辑目标不会变化。
  const base = initialJob ?? initialCopy;
  // svelte-ignore state_referenced_locally -- 仅用于初始化独立表单草稿。
  let name = $state(initialCopy ? `${initialCopy.name}（副本）` : initialJob?.name ?? "");
  let kind = $state<Kind>(base?.task.kind ?? "agent");
  let content = $state(base?.task.execution.goal ?? "");
  let triggerKind = $state<TriggerKind>(base?.trigger.kind ?? "once");
  let onceAt = $state(localDateTimeValue(base?.trigger.kind === "once" ? base.trigger.at : Date.now() + 3_600_000));
  let dailyTime = $state(base?.trigger.kind === "daily" || base?.trigger.kind === "weekly" || base?.trigger.kind === "monthly" ? base.trigger.time : "08:00");
  let weeklyDays = $state(base?.trigger.kind === "weekly" ? base.trigger.weekdays.join(",") : "1,2,3,4,5");
  let monthlyDays = $state(base?.trigger.kind === "monthly" ? base.trigger.daysOfMonth.join(",") : "1");
  let intervalMinutes = $state(base?.trigger.kind === "interval" || base?.trigger.kind === "sensor" ? base.trigger.intervalMinutes : 60);
  let sensorId = $state(base?.trigger.kind === "sensor" ? base.trigger.sensorId : sensors[0]?.id ?? "task-overdue");
  const initialTarget = base?.output.replyTarget;
  let targetChannel = $state<TargetChannel>(initialTarget?.kind === "robot" ? "robot" : initialTarget?.kind === "kb-conversation" ? "kb" : "none");
  let conversationMode = $state<ConversationMode>(initialTarget?.conversationMode ?? "new");
  let localTargets = $state<TargetOption[]>([]);
  let robotTargets = $state<TargetOption[]>([]);
  let selectedLocalConversationId = $state(initialTarget?.kind === "kb-conversation" ? initialTarget.conversationId ?? "" : "");
  let selectedRobotConversationId = $state(initialTarget?.kind === "robot" ? initialTarget.conversationId ?? "" : "");
  let selectedRobotRoute = $state(initialTarget?.kind === "robot" ? initialTarget.routeRef : "");
  let activeRobotProvider = $state("");
  let targetSearch = $state("");
  let targetsLoading = $state(true);
  let localTargetsFailed = $state(false);
  let robotTargetsFailed = $state(false);
  let saving = $state(false);
  let error = $state("");
  const needsReplyTarget = $derived(targetChannel === "robot" || (targetChannel === "kb" && conversationMode === "existing"));
  const replyTargetsFailed = $derived(targetChannel === "robot" ? robotTargetsFailed : localTargetsFailed);
  const selectedTarget = $derived(targetChannel === "robot"
    ? robotTargets.find((option) => option.routeRef === selectedRobotRoute && option.conversationId === selectedRobotConversationId)
      ?? (conversationMode === "new" || !selectedRobotConversationId
        ? robotTargets.find((option) => option.routeRef === selectedRobotRoute)
        : undefined)
    : localTargets.find((option) => option.conversationId === selectedLocalConversationId));
  let visibleTargets = $derived((targetChannel === "robot" ? robotTargets : localTargets).filter((option) => {
    const query = targetSearch.trim().toLocaleLowerCase();
    return !query || option.searchText.includes(query);
  }));

  function localDateTimeValue(timestamp: number): string {
    const date = new Date(timestamp - new Date(timestamp).getTimezoneOffset() * 60_000);
    return date.toISOString().slice(0, 16);
  }

  function providerLabel(provider: string): string {
    return provider === "wechat" ? translate("robot.wechat") : provider === "feishu" ? translate("notifications.center.feishu") : provider === "qq" ? "QQ" : provider;
  }

  function buildReplyTarget(): AutomationReplyTarget | undefined {
    if (targetChannel === "none") return undefined;
    if (targetChannel === "kb" && conversationMode === "new") return { kind: "kb-conversation", conversationMode: "new" };
    if (targetsLoading) throw new Error(translate("ai.automation.loadingDestinationConversations"));
    if (replyTargetsFailed) throw new Error(translate("ai.automation.couldNotLoadDestinationConversationsReopenTheEditor"));
    if (!selectedTarget) throw new Error(translate("ai.automation.chooseAConversationForTheResult"));
    if (targetChannel === "kb") {
      return { kind: "kb-conversation", conversationMode: "existing", conversationId: selectedTarget.conversationId };
    }
    return {
      kind: "robot",
      routeRef: selectedRobotRoute,
      conversationMode,
      ...(conversationMode === "existing" && selectedRobotConversationId
        ? { conversationId: selectedRobotConversationId }
        : {}),
    };
  }

  function setTargetChannel(channel: TargetChannel): void {
    targetChannel = channel;
    targetSearch = "";
    error = "";
  }

  function selectTarget(option: TargetOption): void {
    if (targetChannel === "robot") {
      selectedRobotConversationId = option.conversationId;
      selectedRobotRoute = option.routeRef ?? "";
    } else if (targetChannel === "kb") {
      selectedLocalConversationId = option.conversationId;
    }
    error = "";
  }

  async function refreshTargets(): Promise<void> {
    targetsLoading = true;
    try {
      const snapshot = await restoreKbChatSessions().catch(() => {
        localTargetsFailed = true;
        return null;
      });
      localTargets = (snapshot?.conversations ?? []).map((conversation) => ({
        value: conversation.id,
        conversationId: conversation.id,
        label: conversation.title,
        searchText: `${conversation.title} ${conversation.id}`.toLocaleLowerCase(),
        updatedAt: conversation.updatedAt,
      })).sort((a, b) => b.updatedAt - a.updatedAt);
      const kernel = new RobotKernelClient(getPluginKernelPort(getNotebrainPlugin()));
      const nextRobotTargets: TargetOption[] = [];
      if (kernel.available) {
        const client = new RobotSettingsClient(kernel);
        const settings = await client.getSettings();
        activeRobotProvider = settings.activeProvider === "none" ? "" : settings.activeProvider;
        const sessions = await client.getSessions();
        for (const item of sessions) {
          const key = item.key && typeof item.key === "object" ? item.key as Record<string, unknown> : {};
          const provider = typeof key.provider === "string" ? key.provider : "";
          const accountId = typeof key.accountId === "string" ? key.accountId : "";
          const chatId = typeof key.chatId === "string" ? key.chatId : "";
          const senderId = typeof key.senderId === "string" ? key.senderId : undefined;
          const conversationId = typeof item.conversationId === "string" ? item.conversationId : "";
          if (!conversationId || !accountId || !chatId || provider !== activeRobotProvider) continue;
          const routeRef = encodeAutomationRobotRoute({ provider: provider as "wechat" | "feishu" | "qq", accountId, chatId, ...(senderId ? { senderId } : {}) });
          const title = typeof item.title === "string" && item.title.trim() ? item.title.trim() : translate("ai.automation.robotConversation");
          const label = `${item.active === true ? translate("ai.automation.default") : ""}${providerLabel(provider)} · ${title}`;
          const updatedAt = typeof item.lastActivityAt === "number" ? item.lastActivityAt : typeof item.createdAt === "number" ? item.createdAt : 0;
          nextRobotTargets.push({ value: conversationId, conversationId, routeRef, label, searchText: `${label} ${conversationId}`.toLocaleLowerCase(), updatedAt });
        }
      }
      robotTargets = nextRobotTargets.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      robotTargetsFailed = true;
    } finally {
      targetsLoading = false;
    }
  }

  async function save(): Promise<void> {
    if (!name.trim() || !content.trim()) { error = translate("ai.automation.enterANameAndRunTarget"); return; }
    saving = true; error = "";
    try {
      const current = initialJob ? await automationJobStore.getJob(initialJob.jobId) : undefined;
      if (initialJob && (!current || current.revision !== initialJob.revision)) throw new Error(translate("ai.automation.theJobChangedCloseTheEditorAndReopenIt"));
      const source = current ?? initialCopy;
      const now = Date.now();
      const timeZone = source?.trigger.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai");
      const parseDays = (value: string, max: number) => Array.from(new Set(value.split(",").map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= max)));
      const trigger = kind === "monitor" || triggerKind === "sensor"
        ? { kind: "sensor" as const, sensorId, intervalMinutes, timeZone }
        : triggerKind === "daily" ? { kind: "daily" as const, time: dailyTime, timeZone }
        : triggerKind === "weekly" ? { kind: "weekly" as const, time: dailyTime, weekdays: parseDays(weeklyDays, 7), timeZone }
        : triggerKind === "monthly" ? { kind: "monthly" as const, time: dailyTime, daysOfMonth: parseDays(monthlyDays, 31), timeZone }
        : triggerKind === "interval" ? { kind: "interval" as const, intervalMinutes, anchorAt: source?.trigger.kind === "interval" ? source.trigger.anchorAt : now, timeZone }
        : { kind: "once" as const, at: new Date(onceAt).getTime(), timeZone };
      const execution = {
        goal: content.trim(), profileId: targetChannel === "robot" ? "remote-robot" : "knowledge-chat",
        allowedToolNames: [], allowedActionNames: [], memoryAccess: "none" as const, unattendedWritePolicy: "deny" as const,
        budget: source?.task.execution.budget ?? { ...AUTOMATION_DEFAULT_BUDGET },
      };
      const replyTarget = buildReplyTarget();
      const next: AutomationJobDefinition = {
        schemaVersion: 1, jobId: current?.jobId ?? createAutomationJobId(), revision: current ? current.revision + 1 : 1,
        name: name.trim(), enabled: source?.enabled ?? true, source: current?.source ?? { surface: "settings" }, trigger,
        task: kind === "agent" ? { kind: "agent", execution } : { kind: "monitor", execution },
        runner: source?.runner ?? { deviceId: getNotificationDeviceId(), runtime: "frontend", requiredCapabilities: [] },
        policy: source?.policy ?? { catchUp: "latest", overlap: "skip", maxRetries: 1, maxConsecutiveFailures: 3, expiresAfterMs: 86_400_000 },
        output: { ...(replyTarget ? { replyTarget } : {}) },
        createdAt: current?.createdAt ?? now, updatedAt: now,
      };
      await automationJobStore.saveJob(next, current?.revision);
      await onSaved();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      saving = false;
    }
  }

  onMount(() => void refreshTargets());
</script>

<form class="editor" onsubmit={(event) => { event.preventDefault(); void save(); }}>
  <div class="form-grid">
    <label><span>{translate("workspaces.habits.name")}</span><input class="b3-text-field" bind:value={name} placeholder={translate("ai.automation.eGMorningBriefing")} /></label>
    <label><span>{translate("ai.automation.jobType")}</span><select class="b3-select" bind:value={kind} onchange={() => { if (kind === "monitor") triggerKind = "sensor"; }}><option value="agent">{translate("ai.automation.scheduledAgent")}</option><option value="monitor">{translate("ai.automation.heartbeat")}</option></select></label>
    <label><span>{translate("ai.automation.trigger")}</span><select class="b3-select" bind:value={triggerKind} disabled={kind === "monitor"}><option value="once">{translate("ai.automation.once")}</option><option value="daily">{translate("workspaces.habits.daily")}</option><option value="weekly">{translate("workspaces.calendar.weekly")}</option><option value="monthly">{translate("ai.automation.monthly")}</option><option value="interval">{translate("ai.automation.onAnInterval")}</option>{#if kind === "monitor"}<option value="sensor">{translate("ai.automation.onDataChanges")}</option>{/if}</select></label>
    {#if triggerKind === "once"}<label><span>{translate("ai.automation.runTime")}</span><input class="b3-text-field" type="datetime-local" bind:value={onceAt} /></label>{/if}
    {#if triggerKind === "daily" || triggerKind === "weekly" || triggerKind === "monthly"}<label><span>{translate("ai.automation.runTime")}</span><input class="b3-text-field" type="time" bind:value={dailyTime} /></label>{/if}
    {#if triggerKind === "weekly"}<label><span>{translate("ai.automation.weekdays17CommaSeparated")}</span><input class="b3-text-field" bind:value={weeklyDays} /></label>{/if}
    {#if triggerKind === "monthly"}<label><span>{translate("ai.automation.monthDays131CommaSeparated")}</span><input class="b3-text-field" bind:value={monthlyDays} /></label>{/if}
    {#if triggerKind === "interval" || triggerKind === "sensor"}<label><span>{translate("ai.automation.checkIntervalMinutes")}</span><input class="b3-text-field" type="number" min="1" max="10080" bind:value={intervalMinutes} /></label>{/if}
    {#if triggerKind === "sensor"}<label><span>{translate("ai.automation.heartbeatSensor")}</span><select class="b3-select" bind:value={sensorId}>{#each sensors as sensor}<option value={sensor.id}>{sensor.label}</option>{/each}</select></label>{/if}
    <label class="wide"><span>{translate("ai.automation.runTarget")}</span><textarea class="b3-text-field" rows="5" bind:value={content}></textarea></label>
    <fieldset class="target-panel wide">
      <legend>{translate("ai.automation.sendResultTo")}</legend>
      <div class="segmented" role="group" aria-label={translate("ai.automation.deliveryChannel")}>
        <button type="button" class:active={targetChannel === "none"} onclick={() => setTargetChannel("none")}>{translate("ai.automation.runHistoryOnly")}</button>
        <button type="button" class:active={targetChannel === "kb"} onclick={() => setTargetChannel("kb")}>{translate("ai.automation.localAi")}</button>
        <button type="button" class:active={targetChannel === "robot"} onclick={() => setTargetChannel("robot")}>{translate("ai.automation.robot")}</button>
      </div>
      {#if targetChannel !== "none"}
        <div class="segmented mode" role="group" aria-label={translate("ai.automation.conversationMode")}>
          <button type="button" class:active={conversationMode === "new"} onclick={() => { conversationMode = "new"; targetSearch = ""; }}>{translate("ai.automation.createAConversationEachRun")}</button>
          <button type="button" class:active={conversationMode === "existing"} onclick={() => conversationMode = "existing"}>{translate("ai.automation.useAnExistingConversation")}</button>
        </div>
        {#if needsReplyTarget}
          {#if targetsLoading}
            <div class="target-empty" role="status">{translate("ai.automation.loadingConversations")}</div>
          {:else if replyTargetsFailed}
            <div class="target-empty" role="status">{translate("ai.automation.couldNotLoadConversationsReopenTheEditor")}</div>
          {:else if targetChannel === "robot" && !activeRobotProvider}
            <div class="target-empty">{translate("ai.automation.enableADefaultChannelInRobotAssistantFirst")}</div>
          {:else if targetChannel === "robot" && robotTargets.length === 0}
            <div class="target-empty">{translate("ai.automation.noConversationsForTheDefaultRobot")}</div>
          {:else}
            <label class="target-search">
              <span>{translate("workspaces.favorites.search")}{targetChannel === "robot" ? translate("ai.automation.robot") : translate("widget.media.local")}{translate("ai.automation.conversation")}</span>
              <input class="b3-text-field" type="search" bind:value={targetSearch} placeholder={translate("ai.automation.enterATitleOrConversationId")} />
            </label>
            <div class="target-list" role="listbox" aria-label={translate("ai.automation.selectAConversation")}>
              {#if visibleTargets.length === 0}
                <div class="target-empty">{translate("ai.automation.noConversationsAvailable")}</div>
              {:else}
                {#each visibleTargets as option (option.value)}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedTarget?.value === option.value}
                    class:selected={selectedTarget?.value === option.value}
                    onclick={() => selectTarget(option)}
                  >
                    <span>{option.label}</span><small>{option.conversationId}</small>
                  </button>
                {/each}
              {/if}
            </div>
          {/if}
        {/if}
      {/if}
    </fieldset>
  </div>
  {#if error}<div class="error" role="alert">{error}</div>{/if}
  <footer><button type="button" class="b3-button b3-button--cancel" onclick={onCancel}>{translate("common.cancel")}</button><button type="submit" class="b3-button b3-button--text" disabled={saving || (needsReplyTarget && targetsLoading)}>{saving ? translate("widget.common.saving") : initialJob ? translate("ai.automation.saveChanges") : translate("workspaces.diary.createTask")}</button></footer>
</form>

<style>
  .editor{display:flex;flex:1;min-height:0;flex-direction:column;padding:16px;overflow:auto;box-sizing:border-box}.form-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.form-grid>label{display:flex;flex-direction:column;gap:6px;font-size:12px}.form-grid .wide{grid-column:1/-1}.form-grid input,.form-grid select,.form-grid textarea{box-sizing:border-box;width:100%}.form-grid input:not([type="checkbox"]),.form-grid select{min-height:34px}.target-panel{min-width:0;margin:0;padding:10px 12px;border:1px solid var(--b3-border-color);border-radius:8px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px}.segmented{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:3px;background:var(--b3-theme-background);border-radius:7px}.segmented.mode{grid-template-columns:repeat(2,minmax(0,1fr))}.segmented button{min-height:32px;border:0;border-radius:5px;background:transparent;color:var(--b3-theme-on-surface);cursor:pointer}.segmented button:hover{background:var(--b3-list-hover)}.segmented button.active{background:var(--b3-theme-surface);color:var(--b3-theme-primary);box-shadow:0 1px 3px rgb(0 0 0 / .12)}.target-search{display:flex;flex-direction:column;gap:6px;font-size:12px}.target-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;max-height:190px;overflow:auto;padding:2px}.target-list>button{display:flex;min-width:0;min-height:46px;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;padding:7px 10px;border:1px solid var(--b3-border-color);border-radius:7px;background:var(--b3-theme-surface);color:var(--b3-theme-on-surface);text-align:left;cursor:pointer}.target-list>button:hover{background:var(--b3-list-hover)}.target-list>button.selected{border-color:var(--b3-theme-primary);background:var(--b3-theme-primary-lightest)}.target-list span,.target-list small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.target-list small{color:var(--b3-theme-on-surface-light)}.target-empty{grid-column:1/-1;padding:20px;text-align:center;color:var(--b3-theme-on-surface-light)}.error{margin-top:12px;color:var(--b3-theme-error);font-size:12px}footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--b3-border-color)}
  @media(max-width:760px){.form-grid{grid-template-columns:1fr}.target-list{grid-template-columns:1fr}.segmented{grid-template-columns:1fr}}
</style>
