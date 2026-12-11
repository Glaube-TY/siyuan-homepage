<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import { showMessage } from "siyuan";
  import {
    createCountdownCenterBackup,
    downloadCountdownText,
    exportCountdownCsv,
    importCountdownBackup,
    importCountdownCsv,
    parseCountdownBackup,
    parseCountdownCsv,
    previewCountdownCsvImport,
    previewCountdownImport,
    serializeCountdownBackup,
  } from "@/components/utils/widgetBlock/widget/countdown/countdownImportExport";
  import type { CountdownEventsFile } from "@/components/utils/widgetBlock/widget/countdown/countdownTypes";
  import CountdownIcon from "./CountdownIcon.svelte";
  import CountdownIconButton from "./CountdownIconButton.svelte";
  const { t: workspaceMessage } = useI18n();
  interface Props {
    eventsFile: CountdownEventsFile;
    advancedEnabled: boolean;
    onChanged: () => Promise<void>;
  }
  let { eventsFile, advancedEnabled, onChanged }: Props = $props();
  let includeNotifications = $state(false);
  let mode = $state<"merge" | "replace">("merge");
  let importing = $state(false);
  async function exportJson() {
    try {
      const backup = await createCountdownCenterBackup(
        advancedEnabled && includeNotifications,
      );
      downloadCountdownText(
        `countdown-backup-${Date.now()}.json`,
        serializeCountdownBackup(backup),
        "application/json;charset=utf-8",
      );
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : workspaceMessage("workspaces.countdown.couldNotExport"),
        5000,
        "error",
      );
    }
  }
  function exportCsv() {
    downloadCountdownText(
      `countdown-events-${Date.now()}.csv`,
      exportCountdownCsv(eventsFile),
      "text/csv;charset=utf-8",
    );
  }
  async function read(file: File, type: "json" | "csv") {
    importing = true;
    try {
      const text = await file.text();
      if (type === "json") {
        const shouldIncludeNotifications =
          advancedEnabled && includeNotifications;
        const backup = parseCountdownBackup(text, {
          includeNotifications: shouldIncludeNotifications,
        });
        const preview = previewCountdownImport(eventsFile, backup.eventsFile);
        const accepted = window.confirm(
          workspaceMessage("workspaces.countdown.theDataNewUpdatedConflictsCategories", { value1: String(mode === "replace" ? workspaceMessage("workspaces.countdown.replaceImport") : workspaceMessage("workspaces.countdown.mergeImport")), value2: String(preview.added), value3: String(preview.updated), value4: String(preview.conflicts), value5: String(preview.categories) }),
        );
        if (!accepted) return;
        if (mode === "replace") {
          if (
            !window.confirm(
              workspaceMessage("workspaces.countdown.replacingDataRemovesEventsAndCategoriesAbsent"),
            )
          )
            return;
          const current = await createCountdownCenterBackup(
            advancedEnabled && includeNotifications,
          );
          downloadCountdownText(
            `countdown-before-replace-${Date.now()}.json`,
            serializeCountdownBackup(current),
            "application/json;charset=utf-8",
          );
        }
        await importCountdownBackup(
          backup,
          mode,
          shouldIncludeNotifications,
        );
      } else {
        const result = parseCountdownCsv(
          text,
          eventsFile.categories,
          eventsFile.events,
        );
        if (result.errors.length) {
          showMessage(
            workspaceMessage("workspaces.countdown.csvHasInvalidRowsFirstErrorAt", { value1: String(result.errors.length), value2: String(result.errors[0].line), value3: String(result.errors[0].message) }),
            7000,
            "error",
          );
          return;
        }
        const preview = previewCountdownCsvImport(
          eventsFile,
          result,
          mode,
        );
        const prompt =
          mode === "merge"
            ? workspaceMessage("workspaces.countdown.mergeCsvPrompt", { value1: preview.total, value2: preview.added, value3: preview.updated, value4: preview.conflicts })
            : workspaceMessage("workspaces.countdown.replaceCsvPrompt", { value1: preview.total });
        if (!window.confirm(prompt)) return;
        if (mode === "replace") {
          const current = await createCountdownCenterBackup(false);
          downloadCountdownText(
            `countdown-before-csv-replace-${Date.now()}.json`,
            serializeCountdownBackup(current),
            "application/json;charset=utf-8",
          );
        }
        await importCountdownCsv(eventsFile, result, mode);
      }
      await onChanged();
      showMessage(workspaceMessage("workspaces.countdown.anniversaryDataImported"));
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : workspaceMessage("workspaces.countdown.couldNotImport"),
        7000,
        "error",
      );
    } finally {
      importing = false;
    }
  }
</script>

<div class="shp-countdown-data-port">
  <div class="shp-countdown-data-actions">
    <CountdownIconButton
      name="backup"
      label={workspaceMessage("workspaces.countdown.exportFullJsonBackup")}
      onclick={() => void exportJson()}
    />
    <CountdownIconButton name="csv" label={workspaceMessage("workspaces.countdown.exportCsv")} onclick={exportCsv} />
  </div>
  <label
    ><span>{workspaceMessage("workspaces.countdown.importMode")}</span><select class="b3-text-field" bind:value={mode}
      ><option value="merge">{workspaceMessage("workspaces.countdown.mergeSafely")}</option><option value="replace"
        >{workspaceMessage("workspaces.countdown.replaceAndBackUpFirst")}</option
      ></select
    ></label
  >{#if advancedEnabled}<label
      ><span>{workspaceMessage("workspaces.countdown.includeReminderSettings")}</span><input
        type="checkbox"
        class="b3-switch fn__flex-center"
        bind:checked={includeNotifications}
      /></label
    >{/if}
  <div class="shp-countdown-data-actions">
    <label
      class="shp-countdown-data-file-button"
      class:disabled={importing}
      title={workspaceMessage("workspaces.countdown.importJsonBackup")}
      aria-label={workspaceMessage("workspaces.countdown.importJsonBackup")}
      ><CountdownIcon name="upload" /><input
        type="file"
        accept="application/json,.json"
        disabled={importing}
        onchange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void read(file, "json");
          event.currentTarget.value = "";
        }}
      /></label
    ><label
      class="shp-countdown-data-file-button"
      class:disabled={importing}
      title={workspaceMessage("workspaces.countdown.importCsv")}
      aria-label={workspaceMessage("workspaces.countdown.importCsv")}
      ><CountdownIcon name="upload" /><input
        type="file"
        accept="text/csv,.csv"
        disabled={importing}
        onchange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void read(file, "csv");
          event.currentTarget.value = "";
        }}
      /></label
    >
  </div>
  <p>
    {workspaceMessage("workspaces.countdown.jsonIncludesEventsCategoriesAndGlobalDisplay")}
  </p>
</div>

<style>
  .shp-countdown-data-port {
    display: grid;
    gap: 10px;
  }
  .shp-countdown-data-port label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .shp-countdown-data-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .shp-countdown-data-actions label {
    display: inline-flex;
    justify-content: center;
  }
  .shp-countdown-data-file-button {
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: var(--b3-theme-on-surface);
    cursor: pointer;
  }
  .shp-countdown-data-file-button:hover,
  .shp-countdown-data-file-button:focus-within {
    background: var(--b3-list-hover);
    color: var(--b3-theme-on-background);
    outline: 2px solid
      color-mix(in srgb, var(--b3-theme-primary) 30%, transparent);
    outline-offset: -2px;
  }
  .shp-countdown-data-actions input[type="file"] {
    display: none;
  }
  .shp-countdown-data-port p {
    margin: 0;
    color: var(--b3-theme-on-surface);
    font-size: 12px;
    line-height: 1.6;
  }
  .shp-countdown-data-port .disabled {
    opacity: 0.5;
    pointer-events: none;
  }
  @media (max-width: 600px) {
    .shp-countdown-data-port > label {
      align-items: stretch;
      flex-direction: column;
    }
    .shp-countdown-data-port .b3-text-field {
      width: 100%;
      max-width: none;
    }
  }
</style>
