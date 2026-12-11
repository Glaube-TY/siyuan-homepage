<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
  import SettingSection from "@/libs/components/SettingSection.svelte";
  import type { StaticMessageKey } from "@/i18n/createI18n";
  import type { NotificationDeliveryHistoryRecord } from "../types";
    const { t: uiText, date } = useI18n();
  const dateOptions = { dateStyle: "medium", timeStyle: "short" } as const;
  const sourceKeys: Readonly<Partial<Record<string, StaticMessageKey>>> = {
    task: "notifications.center.source.task",
    review: "notifications.center.source.review",
    focus: "notifications.center.source.focus",
    countdown: "notifications.center.source.countdown",
    diary: "notifications.center.source.diary",
    project: "notifications.center.source.project",
    manual: "notifications.center.source.manual",
    system: "notifications.center.source.system",
  };
  function formatDate(value: string): string {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? date(parsed, dateOptions) : value;
  }
  function formatSource(value: string): string {
    const key = Object.hasOwn(sourceKeys, value) ? sourceKeys[value] : undefined;
    return key ? uiText(key) : value;
  }
  interface Props { records: NotificationDeliveryHistoryRecord[]; error?: string | null; }
  let { records, error = null }: Props = $props();
  interface DeliveryGroup { key: string; title: string; source: string; type: string; scheduledAt?: string; lastAttemptAt: string; deliveries: NotificationDeliveryHistoryRecord[]; }
  function groupRecords(items: NotificationDeliveryHistoryRecord[]): DeliveryGroup[] {
    const groups = new Map<string, DeliveryGroup>();
    for (const record of items) {
      const key = `${record.eventId}:${record.occurrenceKey}`;
      const group = groups.get(key) ?? { key, title: record.title, source: record.source, type: record.type, scheduledAt: record.scheduledAt, lastAttemptAt: record.lastAttemptAt, deliveries: [] };
      group.deliveries.push(record);
      if (record.lastAttemptAt > group.lastAttemptAt) group.lastAttemptAt = record.lastAttemptAt;
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => b.lastAttemptAt.localeCompare(a.lastAttemptAt));
  }
</script>
<SettingSection title={uiText("notifications.center.recentDeliveries")}>
  {#if error}<p class="shp-notification-error">{uiText("notifications.center.couldNotLoadHistory")} {error}</p>{/if}
  {#if records.length === 0 && !error}<p class="shp-notification-history-empty">{uiText("notifications.center.noDeliveriesYet")}</p>{:else if records.length > 0}
    <div class="shp-notification-history-list">
      {#each groupRecords(records) as group (group.key)}
        <div class="shp-notification-history-item">
          <div class="shp-notification-history-heading"><strong>{group.title}</strong><small title={group.type}>{formatSource(group.source)}{group.scheduledAt ? uiText("notifications.center.delivery.scheduledAt", { date: formatDate(group.scheduledAt) }) : ""}</small></div>
          <div class="shp-notification-history-deliveries">{#each group.deliveries as record (record.id)}<span class:shp-notification-history-failed={record.status === "failed"}>{uiText("notifications.center.delivery.targetStatus", { target: record.targetTitle, status: uiText(`notifications.center.delivery.${record.status}`) })}{record.errorMessage ? `（${record.errorMessage}）` : ""}</span>{/each}</div>
          <time>{formatDate(group.lastAttemptAt)}</time>
        </div>
      {/each}
    </div>
  {/if}
</SettingSection>

<style>
  .shp-notification-history-list { display: grid; gap: 8px; }
  .shp-notification-history-item { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(180px, auto) auto; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--b3-border-color); border-radius: 8px; }
  .shp-notification-history-heading, .shp-notification-history-deliveries { display: grid; min-width: 0; gap: 4px; overflow-wrap: anywhere; }
  .shp-notification-history-item small, .shp-notification-history-item time, .shp-notification-history-empty { color: var(--b3-theme-on-surface); font-size: 12px; }
  .shp-notification-history-empty, .shp-notification-error { margin: 0; line-height: 1.5; }
  .shp-notification-history-failed, .shp-notification-error { color: var(--b3-theme-error); }
  @media (max-width: 700px) { .shp-notification-history-item { grid-template-columns: 1fr; } }
</style>
