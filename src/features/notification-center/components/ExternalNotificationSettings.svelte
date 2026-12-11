<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingRow from "@/libs/components/SettingRow.svelte";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import { createNotificationExternalChannelId } from "../notification-center-settings-store";
  import type { NotificationCenterSettings, NotificationExternalChannel } from "../types";
    const { t: uiText } = useI18n();
  interface Props { value: NotificationCenterSettings["external"]; disabled?: boolean; onChange: (value: NotificationCenterSettings["external"]) => void; onTest: (channelId: string) => void; }
  let { value, disabled = false, onChange, onTest }: Props = $props();
  const patch = (next: Partial<NotificationCenterSettings["external"]>) => onChange({ ...value, ...next });
  function add(type: "webhook" | "feishu"): void {
    const now = new Date().toISOString();
    const base = { id: createNotificationExternalChannelId(type), title: type === "feishu" ? uiText("settings.nav.robotAssistant.feishu") : "Webhook", enabled: true, createdAt: now, updatedAt: now, timeoutMs: 10000 };
    const channel: NotificationExternalChannel = type === "feishu"
      ? { ...base, type, webhookUrl: "", secret: "", messageFormat: "text" }
      : { ...base, type, method: "POST", url: "", bodyTemplateMode: "default" };
    patch({ channels: [...value.channels, channel] });
  }
  function update(id: string, next: Partial<NotificationExternalChannel>): void {
    patch({ channels: value.channels.map((channel) => channel.id === id ? { ...channel, ...next, updatedAt: new Date().toISOString() } as NotificationExternalChannel : channel) });
  }
  function remove(id: string): void { patch({ channels: value.channels.filter((channel) => channel.id !== id), defaultChannelIds: value.defaultChannelIds.filter((item) => item !== id) }); }
  function toggleDefault(id: string, checked: boolean): void { patch({ defaultChannelIds: checked ? [...new Set([...value.defaultChannelIds, id])] : value.defaultChannelIds.filter((item) => item !== id) }); }
  function updateHeaders(channel: NotificationExternalChannel, text: string): void {
    if (channel.type !== "webhook") return;
    try { const parsed = text.trim() ? JSON.parse(text) : undefined; update(channel.id, { headers: parsed }); } catch { /* 输入未完成时不覆盖 */ }
  }
</script>
<SettingSection title={uiText("notifications.center.externalNotifications")}>
  <SettingRow title={uiText("notifications.center.enableExternalNotifications")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.enabled} {disabled} onchange={(e) => patch({ enabled: e.currentTarget.checked })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.rateLimitPerChannel")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.rateLimit.enabled} {disabled} onchange={(e) => patch({ rateLimit: { ...value.rateLimit, enabled: e.currentTarget.checked } })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.minimumSendInterval")}>
    <div class="shp-notification-value-with-unit">
      <input type="number" class="b3-text-field control-sm" aria-label={uiText("notifications.center.minimumSendIntervalMs")} min="0" max="60000" value={value.rateLimit.minIntervalMs} {disabled} onchange={(event) => patch({ rateLimit: { ...value.rateLimit, minIntervalMs: Number(event.currentTarget.value) } })} />
      <span aria-hidden="true">{uiText("notifications.center.ms")}</span>
    </div>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.inMemoryDeduplication")}>
    <input type="checkbox" class="b3-switch fn__flex-center" checked={value.dedupe.enabled} {disabled} onchange={(e) => patch({ dedupe: { ...value.dedupe, enabled: e.currentTarget.checked } })} />
  </SettingRow>
  <SettingRow title={uiText("notifications.center.deduplicationWindow")}>
    <div class="shp-notification-value-with-unit">
      <input type="number" class="b3-text-field control-sm" aria-label={uiText("notifications.center.deduplicationWindowMs")} min="1000" max="3600000" value={value.dedupe.windowMs} {disabled} onchange={(event) => patch({ dedupe: { ...value.dedupe, windowMs: Number(event.currentTarget.value) } })} />
      <span aria-hidden="true">{uiText("notifications.center.ms")}</span>
    </div>
  </SettingRow>
  <SettingRow title={uiText("notifications.center.channels")}>
    <div class="shp-notification-channel-actions">
      <button type="button" class="b3-button shp-notification-action" {disabled} onclick={() => add("webhook")}>{uiText("notifications.center.addWebhook")}</button>
      <button type="button" class="b3-button shp-notification-action" {disabled} onclick={() => add("feishu")}>{uiText("notifications.center.addFeishu")}</button>
    </div>
  </SettingRow>
  {#each value.channels as channel (channel.id)}
    <div class="shp-notification-channel-card">
      <div class="shp-notification-channel-header">
        <div><strong>{channel.title}</strong><span>{channel.type === "feishu" ? uiText("notifications.center.feishu") : "Webhook"}</span></div>
        <div class="shp-notification-channel-switches">
          <label><span>{uiText("notifications.center.enable")}</span><input type="checkbox" class="b3-switch fn__flex-center" checked={channel.enabled} {disabled} onchange={(e) => update(channel.id, { enabled: e.currentTarget.checked })} /></label>
          <label><span>{uiText("notifications.center.defaultChannel")}</span><input type="checkbox" class="b3-switch fn__flex-center" checked={value.defaultChannelIds.includes(channel.id)} {disabled} onchange={(e) => toggleDefault(channel.id, e.currentTarget.checked)} /></label>
        </div>
      </div>
      <SettingRow title={uiText("workspaces.habits.name")}>
        <input class="b3-text-field control-lg" value={channel.title} {disabled} onchange={(e) => update(channel.id, { title: e.currentTarget.value })} />
      </SettingRow>
      <SettingRow title={uiText("notifications.center.timeout")}>
        <div class="shp-notification-value-with-unit">
          <input type="number" class="b3-text-field control-sm" aria-label={uiText("notifications.center.timeoutMs")} min="1000" max="60000" value={channel.timeoutMs ?? 10000} {disabled} onchange={(event) => update(channel.id, { timeoutMs: Number(event.currentTarget.value) })} />
          <span aria-hidden="true">{uiText("notifications.center.ms")}</span>
        </div>
      </SettingRow>
      {#if channel.type === "webhook"}
        <SettingRow title={uiText("notifications.center.webhookUrl")} description={uiText("notifications.center.urlsAreEncryptedBeforeTheyAreSaved")}>
          <input type="password" class="b3-text-field control-lg" value={channel.url} {disabled} onchange={(e) => update(channel.id, { url: e.currentTarget.value })} />
        </SettingRow>
        <SettingRow title="Headers JSON" description={uiText("notifications.center.enterNewHeadersToReplaceTheSavedValuesSecretsAre")}>
          <textarea class="b3-text-field control-full shp-notification-textarea" {disabled} placeholder={Object.keys(channel.headers ?? {}).length > 0 ? uiText("notifications.center.configured", { value1: String(Object.keys(channel.headers ?? {}).join(", ")) }) : "{\n  \"Authorization\": \"Bearer ...\"\n}"} onchange={(e) => updateHeaders(channel, e.currentTarget.value)}></textarea>
        </SettingRow>
        <SettingRow title={uiText("notifications.center.payloadTemplate")}>
          <select class="b3-text-field control-md" value={channel.bodyTemplateMode ?? "default"} {disabled} onchange={(e) => update(channel.id, { bodyTemplateMode: e.currentTarget.value as "default" | "customJson" })}><option value="default">{uiText("notifications.center.defaultJson")}</option><option value="customJson">{uiText("notifications.center.customJson")}</option></select>
        </SettingRow>
        {#if channel.bodyTemplateMode === "customJson"}<SettingRow title={uiText("notifications.center.jsonTemplate")} description={uiText("notifications.center.useExistingNotificationVariablesToBuildTheRequestBody")}><textarea class="b3-text-field control-full shp-notification-textarea" value={channel.customJsonTemplate ?? ""} {disabled} onchange={(e) => update(channel.id, { customJsonTemplate: e.currentTarget.value })}></textarea></SettingRow>{/if}
      {:else}
        <SettingRow title={uiText("notifications.center.feishuWebhook")} description={uiText("notifications.center.urlsAreEncryptedBeforeTheyAreSaved")}><input type="password" class="b3-text-field control-lg" value={channel.webhookUrl} {disabled} onchange={(e) => update(channel.id, { webhookUrl: e.currentTarget.value })} /></SettingRow>
        <SettingRow title={uiText("notifications.center.signingSecret")} description={uiText("notifications.center.secretsAreEncryptedBeforeTheyAreSaved")}><input type="password" class="b3-text-field control-lg" value={channel.secret ?? ""} {disabled} onchange={(e) => update(channel.id, { secret: e.currentTarget.value })} /></SettingRow>
        <SettingRow title={uiText("notifications.center.messageFormat")}><select class="b3-text-field control-md" value={channel.messageFormat ?? "text"} {disabled} onchange={(e) => update(channel.id, { messageFormat: e.currentTarget.value as "text" | "post" })}><option value="text">{uiText("workspaces.chart.group.text")}</option><option value="post">{uiText("widget.tasks.richText")}</option></select></SettingRow>
      {/if}
      <div class="shp-notification-channel-footer"><button type="button" class="b3-button shp-notification-action" disabled={disabled || !value.enabled || !channel.enabled} onclick={() => onTest(channel.id)}>{uiText("notifications.center.test")}</button><button type="button" class="b3-button b3-button--cancel shp-notification-danger-button" {disabled} onclick={() => remove(channel.id)}>{uiText("common.delete")}</button></div>
    </div>
  {/each}
</SettingSection>

<style>
  .shp-notification-channel-actions, .shp-notification-channel-footer, .shp-notification-channel-switches { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
  .shp-notification-channel-card { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--b3-border-color); border-radius: 8px; }
  .shp-notification-channel-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 4px 8px 8px; }
  .shp-notification-channel-header > div:first-child { display: grid; gap: 2px; }
  .shp-notification-channel-header span { color: var(--b3-theme-on-surface); font-size: 12px; }
  .shp-notification-channel-switches label { display: flex; align-items: center; gap: 6px; }
  .shp-notification-channel-footer { padding-top: 8px; }
  .shp-notification-danger-button { color: var(--b3-theme-error); }
  .shp-notification-textarea { min-height: 80px; resize: vertical; box-sizing: border-box; }
  @media (max-width: 480px) { .shp-notification-channel-header { align-items: flex-start; flex-direction: column; } .shp-notification-channel-actions, .shp-notification-channel-footer, .shp-notification-channel-switches { justify-content: flex-start; } }
</style>
