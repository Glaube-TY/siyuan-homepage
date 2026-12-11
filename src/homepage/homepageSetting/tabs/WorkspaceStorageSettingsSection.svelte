<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy } from "svelte";
    import { getWorkspaceStorageChecked, type WorkspaceStorageData } from "@/api";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { formatStorageSize, formatStorageTime, workspaceStorageFailure, WORKSPACE_DIRECTORY_LABELS } from "./workspaceStorage";

    const { t } = useI18n();

    let result: WorkspaceStorageData | null = $state(null);
    let busy = $state(false);
    let failure = $state("");
    let alive = true;
    let controller: AbortController | null = null;
    onDestroy(() => { alive = false; controller?.abort(); });

    async function loadStorage(): Promise<void> {
        if (!alive || busy) return;
        busy = true;
        failure = "";
        controller = new AbortController();
        try {
            const data = await getWorkspaceStorageChecked(controller.signal);
            if (alive) result = data;
        } catch (error) {
            if (alive) failure = workspaceStorageFailure(error);
        } finally {
            if (alive) { busy = false; controller = null; }
        }
    }
</script>

<SettingSection title={t("settings.workspaceStorage")}>
    <SettingRow title={t("settings.currentKernelWorkspace")} description={t("settings.ifConnectedToARemoteKernelThis")}>
        <button type="button" class="b3-button b3-button--outline" disabled={busy} aria-busy={busy} onclick={loadStorage}>
            {busy ? t("settings.measuring") : result ? t("settings.measureAgain") : t("settings.measureStorage")}
        </button>
    </SettingRow>
    {#if failure}
        <p role="alert">{failure}{result ? t("settings.refreshFailedTheLastSuccessfulMeasurementIs") : ""}</p>
    {:else}
        <p role="status">{busy ? (result ? t("settings.measuringAgainTheLastSuccessfulMeasurementIs") : t("settings.measuringWorkspaceStorage"))
            : result ? t("settings.measurementComplete") : t("settings.selectMeasureStorageToScanTheWorkspace")}</p>
    {/if}
    {#if result}
        <SettingRow title={t("settings.totalWorkspaceStorage")} description={t("settings.totalBytesInRegularFilesExcludingDirectory")}><span>{formatStorageSize(result.totalSize)}</span></SettingRow>
        <SettingRow title={t("settings.assetStorage")} description={t("settings.alreadyCountedInDataStorageAndIn")}><span>{formatStorageSize(result.assetsSize)}</span></SettingRow>
        <SettingRow title={t("settings.measuredAt")}><time datetime={new Date(result.calculatedAt).toISOString()}>{formatStorageTime(result.calculatedAt)}</time></SettingRow>
        {#each result.directories as entry (entry.name)}
            <SettingRow title={`${WORKSPACE_DIRECTORY_LABELS[entry.name]}（${entry.name}）`}><span>{formatStorageSize(entry.size)}</span></SettingRow>
        {/each}
    {/if}
</SettingSection>
