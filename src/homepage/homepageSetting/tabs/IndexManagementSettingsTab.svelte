<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { formatLocalDate } from "@/components/tools/date-utils";
    import { showMessage } from "siyuan";
    import { writeTextToClipboard } from "@/libs/clipboard";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { openEmptyDocCleanerDialog } from "@/homepage/features/emptyDocCleaner/openEmptyDocCleanerDialog";
    import type { ComponentMigrationStatus } from "@/components/utils/widgetBlock/widget/common/componentMigrationTypes";
    import {
        rebuildAllHomepageIndexes,
        refreshAllHomepageIndexes,
        rebuildEnhancedDiaryProjectIndexes,
        type RebuildAllResult,
        type RefreshAllResult,
    } from "@/components/tools/homepageIndexManagement";
    import {
        rebuildTaskIndexFromGlobalSql,
        rebuildHeatmapDailyIndexFromGlobalSql,
        refreshFavoritesIndex,
        refreshReviewIndex,
        refreshTaskIndexFromRecentDocuments,
        refreshHeatmapIndexFromRecentDocuments,
    } from "@/components/tools/siyuanComponentDataApi";
    import {
        rebuildStatIndexFromGlobalSql,
        refreshStatIndexFromRecentDocuments,
        getStatIndexStatus,
    } from "@/components/tools/statisticalAPI";
    import { loadEnhancedDiaryConfig } from "@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryConfig";
    import {
        ENHANCED_DIARY_INDEXES_UPDATED_EVENT,
        getEnhancedDiaryIndexStatus,
        rebuildEnhancedDiaryIndex,
        refreshEnhancedDiaryIndex,
    } from "@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryIndex";
    import {
        getEnhancedDiaryProjectIndexStatus,
    } from "@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryProjectIndex";
    import {
        getEnhancedDiaryProjectRecordIndexStatus,
        readEnhancedDiaryProjectRecordIndex,
        formatEnhancedDiaryProjectRecordDiagnostics,
    } from "@/components/utils/widgetBlock/widget/enhancedDiary/enhancedDiaryProjectRecordIndex";

    const { t } = useI18n();

    type StatusChangeHandler = (status: ComponentMigrationStatus) => void | Promise<void>;

    interface Props {
        plugin: any;
        favoritesIndexStatus?: ComponentMigrationStatus;
        reviewDocsIndexStatus?: ComponentMigrationStatus;
        taskIndexStatus?: ComponentMigrationStatus;
        heatmapIndexStatus?: ComponentMigrationStatus;
        statIndexStatus?: ComponentMigrationStatus;
        enhancedDiaryIndexStatus?: ComponentMigrationStatus;
        onFavoritesStatusChange?: StatusChangeHandler;
        onReviewDocsStatusChange?: StatusChangeHandler;
        onTaskIndexStatusChange?: StatusChangeHandler;
        onHeatmapIndexStatusChange?: StatusChangeHandler;
        onStatIndexStatusChange?: StatusChangeHandler;
        onEnhancedDiaryIndexStatusChange?: StatusChangeHandler;
    }

    let {
        plugin,
        favoritesIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        reviewDocsIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        taskIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        heatmapIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        statIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        enhancedDiaryIndexStatus = $bindable<ComponentMigrationStatus>({ lastStatus: "idle" }),
        onFavoritesStatusChange = undefined,
        onReviewDocsStatusChange = undefined,
        onTaskIndexStatusChange = undefined,
        onHeatmapIndexStatusChange = undefined,
        onStatIndexStatusChange = undefined,
        onEnhancedDiaryIndexStatusChange = undefined,
    }: Props = $props();

    let isRebuildingAll = $state(false);
    let isRefreshingAll = $state(false);

    let isFavoritesRefreshing = $state(false);
    let isReviewRefreshing = $state(false);
    let isTaskRebuilding = $state(false);
    let isTaskRefreshing = $state(false);
    let isHeatmapRebuilding = $state(false);
    let isHeatmapRefreshing = $state(false);
    let isStatRebuilding = $state(false);
    let isStatRefreshing = $state(false);
    let isEnhancedDiaryRebuilding = $state(false);
    let isEnhancedDiaryRefreshing = $state(false);
    let isProjectIndexRebuilding = $state(false);
    let projectIndexStatus = $state<ComponentMigrationStatus>({ lastStatus: "idle" });
    let isCopyingProjectRecordDiagnostics = $state(false);
    let projectRecordIndexStatus = $state<ComponentMigrationStatus>({ lastStatus: "idle" });

    let heatmapRebuildMonths = $state(12);
    let isActive = true;

    function clampHeatmapMonths(value: number): number {
        return Math.max(1, Math.min(60, Math.floor(Number(value) || 12)));
    }

    function formatStatus(status: ComponentMigrationStatus): string {
        if (!status.lastRunAt && (!status.lastStatus || status.lastStatus === "idle")) {
            return t("ai.settings.neverRun");
        }
        const time = status.lastRunAt ? new Date(status.lastRunAt).toLocaleString() : t("ai.settings.unknownTime");
        const counts: string[] = [];
        if (typeof status.migratedCount === "number") counts.push(`${status.source === "enhanced-diary-project-record-incomplete" ? t("ai.settings.existingAssociations") : t("ai.settings.written")} ${status.migratedCount}`);
        if (typeof status.refreshedCount === "number") counts.push(t("ai.settings.refreshed", { value: String(status.refreshedCount) }));
        if (typeof status.removedCount === "number" && status.removedCount > 0) counts.push(t("ai.settings.cleanedUp", { value: String(status.removedCount) }));
        if (typeof status.skippedCount === "number" && status.skippedCount > 0) counts.push(t("ai.settings.skipped", { value: String(status.skippedCount) }));
        const countText = counts.length > 0 ? `（${counts.join("，")}）` : "";
        const label = status.source === "enhanced-diary-project-record-incomplete" ? t("ai.settings.rebuildIncomplete")
            : status.source === "enhanced-diary-project-record-read-error" ? t("ai.settings.readFailed")
            : status.source === "enhanced-diary-project-record-write-error" ? t("ai.settings.writeFailed")
            : status.lastStatus === "success" ? t("ai.automation.succeeded") : status.lastStatus === "error" ? t("notifications.center.delivery.failed") : t("ai.settings.notRun");
        return `${label} · ${time}${countText}`;
    }

    function dispatchEnhancedDiaryIndexesUpdated(): void {
        window.dispatchEvent(new CustomEvent(ENHANCED_DIARY_INDEXES_UPDATED_EVENT));
    }

    function anyEnhancedDiaryIndexSucceeded(statuses: ComponentMigrationStatus[]): boolean {
        return statuses.some((status) => status.lastStatus === "success");
    }

    function formatProjectIndexesStatus(project: ComponentMigrationStatus, records: ComponentMigrationStatus): string {
        if (project.lastStatus === "success" && records.lastStatus === "success") {
            const projectCount = typeof project.migratedCount === "number" ? t("ai.settings.projects", { value: String(project.migratedCount) }) : t("ai.settings.projectStructureUpdated");
            return t("ai.settings.succeededLinkedProjectEntries", { value: String(projectCount), detail: String(records.migratedCount ?? 0), context: String(formatStatus(records)) });
        }
        return t("ai.settings.projectStructureEntryLinks", { value: String(formatStatus(project)), detail: String(formatStatus(records)) });
    }

    onMount(() => {
        let active = true;
        void (async () => {
            try {
                const realStatStatus = await getStatIndexStatus();
                if (!active) return;
                statIndexStatus = {
                    lastStatus: realStatStatus.status,
                    lastRunAt: realStatStatus.updatedAt,
                    lastMessage: t("ai.settings.items", { value: String(realStatStatus.message), detail: String(realStatStatus.docsCount) }),
                    migratedCount: realStatStatus.docsCount,
                };
                const config = await loadEnhancedDiaryConfig(plugin);
                const [diaryStatus, projectStatus, recordStatus] = await Promise.all([
                    getEnhancedDiaryIndexStatus(config.dailyNotebookId || ""),
                    getEnhancedDiaryProjectIndexStatus(config.projectStorage),
                    getEnhancedDiaryProjectRecordIndexStatus(config.dailyNotebookId || ""),
                ]);
                if (!active) return;
                enhancedDiaryIndexStatus = diaryStatus;
                projectIndexStatus = projectStatus;
                projectRecordIndexStatus = recordStatus;
            } catch (error) {
                if (!active) return;
                const status: ComponentMigrationStatus = {
                    lastStatus: "error",
                    lastMessage: error instanceof Error ? error.message : t("ai.settings.couldNotReadDiaryIndexStatus"),
                };
                enhancedDiaryIndexStatus = status;
                projectIndexStatus = { ...status };
                projectRecordIndexStatus = { ...status };
            }
        })();
        return () => { active = false; isActive = false; };
    });

    async function handleRebuildAll() {
        if (!plugin || isRebuildingAll || isRefreshingAll || isProjectIndexRebuilding) return;
        isRebuildingAll = true;
        try {
            const results = await rebuildAllHomepageIndexes(plugin, { heatmapMonths: heatmapRebuildMonths });
            if (isActive) await applyResults(results);
        } finally {
            if (isActive) isRebuildingAll = false;
        }
    }

    async function handleRefreshAll() {
        if (!plugin || isRefreshingAll || isRebuildingAll || isProjectIndexRebuilding) return;
        isRefreshingAll = true;
        try {
            const results = await refreshAllHomepageIndexes(plugin);
            if (isActive) await applyRefreshResults(results);
        } finally {
            if (isActive) isRefreshingAll = false;
        }
    }

    async function applyResults(results: RebuildAllResult) {
        favoritesIndexStatus = results.favorites;
        await onFavoritesStatusChange?.(results.favorites);
        reviewDocsIndexStatus = results.review;
        await onReviewDocsStatusChange?.(results.review);
        taskIndexStatus = results.task;
        await onTaskIndexStatusChange?.(results.task);
        heatmapIndexStatus = results.heatmap;
        await onHeatmapIndexStatusChange?.(results.heatmap);
        statIndexStatus = results.stat;
        await onStatIndexStatusChange?.(results.stat);
        enhancedDiaryIndexStatus = results.enhancedDiary;
        await onEnhancedDiaryIndexStatusChange?.(results.enhancedDiary);
        projectIndexStatus = results.enhancedDiaryProject;
        projectRecordIndexStatus = results.enhancedDiaryProjectRecord;
        if (anyEnhancedDiaryIndexSucceeded([results.enhancedDiary, results.enhancedDiaryProject, results.enhancedDiaryProjectRecord])) {
            dispatchEnhancedDiaryIndexesUpdated();
        }
    }

    async function applyRefreshResults(results: RefreshAllResult) {
        favoritesIndexStatus = results.favorites;
        await onFavoritesStatusChange?.(results.favorites);
        reviewDocsIndexStatus = results.review;
        await onReviewDocsStatusChange?.(results.review);
        taskIndexStatus = results.task;
        await onTaskIndexStatusChange?.(results.task);
        heatmapIndexStatus = results.heatmap;
        await onHeatmapIndexStatusChange?.(results.heatmap);
        statIndexStatus = results.stat;
        await onStatIndexStatusChange?.(results.stat);
        enhancedDiaryIndexStatus = results.enhancedDiary;
        await onEnhancedDiaryIndexStatusChange?.(results.enhancedDiary);
        projectIndexStatus = results.enhancedDiaryProject;
        projectRecordIndexStatus = results.enhancedDiaryProjectRecord;
        if (anyEnhancedDiaryIndexSucceeded([results.enhancedDiary, results.enhancedDiaryProject, results.enhancedDiaryProjectRecord])) {
            dispatchEnhancedDiaryIndexesUpdated();
        }
    }

    async function handleFavoritesRefresh() {
        if (!plugin || isFavoritesRefreshing) return;
        isFavoritesRefreshing = true;
        try {
            const status = await refreshFavoritesIndex(plugin);
            favoritesIndexStatus = status;
            await onFavoritesStatusChange?.(status);
        } finally {
            isFavoritesRefreshing = false;
        }
    }

    async function handleReviewRefresh() {
        if (!plugin || isReviewRefreshing) return;
        isReviewRefreshing = true;
        try {
            const status = await refreshReviewIndex(plugin);
            reviewDocsIndexStatus = status;
            await onReviewDocsStatusChange?.(status);
        } finally {
            isReviewRefreshing = false;
        }
    }

    async function handleTaskRebuild() {
        if (!plugin || isTaskRebuilding) return;
        isTaskRebuilding = true;
        try {
            const status = await rebuildTaskIndexFromGlobalSql(plugin);
            taskIndexStatus = status;
            await onTaskIndexStatusChange?.(status);
        } finally {
            isTaskRebuilding = false;
        }
    }

    async function handleTaskRefresh() {
        if (!plugin || isTaskRefreshing) return;
        isTaskRefreshing = true;
        try {
            const status = await refreshTaskIndexFromRecentDocuments(plugin, { force: true });
            taskIndexStatus = status;
            await onTaskIndexStatusChange?.(status);
        } finally {
            isTaskRefreshing = false;
        }
    }

    async function handleHeatmapRebuild() {
        if (!plugin || isHeatmapRebuilding) return;
        isHeatmapRebuilding = true;
        try {
            const clamped = clampHeatmapMonths(heatmapRebuildMonths);
            const now = new Date();
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            const start = new Date(now);
            start.setMonth(start.getMonth() - clamped + 1, 1);
            const status = await rebuildHeatmapDailyIndexFromGlobalSql(
                plugin,
                formatLocalDate(start),
                formatLocalDate(end),
            );
            heatmapIndexStatus = status;
            await onHeatmapIndexStatusChange?.(status);
        } finally {
            isHeatmapRebuilding = false;
        }
    }

    async function handleHeatmapRefresh() {
        if (!plugin || isHeatmapRefreshing) return;
        isHeatmapRefreshing = true;
        try {
            const status = await refreshHeatmapIndexFromRecentDocuments(plugin, { force: true });
            heatmapIndexStatus = status;
            await onHeatmapIndexStatusChange?.(status);
        } finally {
            isHeatmapRefreshing = false;
        }
    }

    async function handleStatRebuild() {
        if (!plugin || isStatRebuilding) return;
        isStatRebuilding = true;
        try {
            const status = await rebuildStatIndexFromGlobalSql(plugin);
            statIndexStatus = status;
            await onStatIndexStatusChange?.(status);
        } finally {
            isStatRebuilding = false;
        }
    }

    async function handleStatRefresh() {
        if (!plugin || isStatRefreshing) return;
        isStatRefreshing = true;
        try {
            const status = await refreshStatIndexFromRecentDocuments(plugin, { force: true });
            statIndexStatus = status;
            await onStatIndexStatusChange?.(status);
        } finally {
            isStatRefreshing = false;
        }
    }

    async function handleEnhancedDiaryRebuild() {
        if (!plugin || isEnhancedDiaryRebuilding) return;
        isEnhancedDiaryRebuilding = true;
        try {
            const config = await loadEnhancedDiaryConfig(plugin);
            const status = await rebuildEnhancedDiaryIndex(config.dailyNotebookId || "");
            enhancedDiaryIndexStatus = status;
            await onEnhancedDiaryIndexStatusChange?.(status);
            if (status.lastStatus === "success") dispatchEnhancedDiaryIndexesUpdated();
        } finally {
            isEnhancedDiaryRebuilding = false;
        }
    }

    async function handleEnhancedDiaryRefresh() {
        if (!plugin || isEnhancedDiaryRefreshing) return;
        isEnhancedDiaryRefreshing = true;
        try {
            const config = await loadEnhancedDiaryConfig(plugin);
            const status = await refreshEnhancedDiaryIndex(config.dailyNotebookId || "", { force: true });
            enhancedDiaryIndexStatus = status;
            await onEnhancedDiaryIndexStatusChange?.(status);
            if (status.lastStatus === "success") dispatchEnhancedDiaryIndexesUpdated();
        } finally {
            isEnhancedDiaryRefreshing = false;
        }
    }

    async function handleProjectIndexRebuild() {
        if (!plugin || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll) return;
        isProjectIndexRebuilding = true;
        try {
            const config = await loadEnhancedDiaryConfig(plugin);
            const results = await rebuildEnhancedDiaryProjectIndexes(config);
            if (!isActive) return;
            projectIndexStatus = results.enhancedDiaryProject;
            projectRecordIndexStatus = results.enhancedDiaryProjectRecord;
            if (anyEnhancedDiaryIndexSucceeded([projectIndexStatus, projectRecordIndexStatus]) || projectRecordIndexStatus.changed) dispatchEnhancedDiaryIndexesUpdated();
        } catch (error) {
            if (!isActive) return;
            projectIndexStatus = { lastStatus: "error", lastMessage: error instanceof Error ? error.message : t("ai.settings.couldNotReadProjectSettings") };
            projectRecordIndexStatus = { lastStatus: "idle", lastMessage: t("ai.settings.theProjectEntryStepDidNotRunExistingAssociations") };
        } finally {
            if (isActive) isProjectIndexRebuilding = false;
        }
    }

    async function handleCopyProjectRecordDiagnostics() {
        if (!plugin || projectRecordIndexStatus.source !== "enhanced-diary-project-record-incomplete" || isCopyingProjectRecordDiagnostics || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll) return;
        isCopyingProjectRecordDiagnostics = true;
        try {
            const config = await loadEnhancedDiaryConfig(plugin);
            const index = await readEnhancedDiaryProjectRecordIndex(config.dailyNotebookId || "", { fresh: true });
            if (!isActive) return;
            await writeTextToClipboard(formatEnhancedDiaryProjectRecordDiagnostics(index));
            if (isActive) showMessage(t("settings.diagnosticsCopiedWithoutNoteOrProjectContent"));
        } catch { if (isActive) showMessage(t("settings.couldNotReadOrCopyDiagnosticsTry"), 5000, "error"); }
        finally { if (isActive) isCopyingProjectRecordDiagnostics = false; }
    }
</script>

<SettingSection title={t("settings.indexOperations")}>
    <SettingRow
        title={t("settings.rebuildAllIndexes")}
        description={t("settings.rebuildEveryLocalWidgetIndexThisRuns")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleRebuildAll}
            disabled={!plugin || isRebuildingAll || isRefreshingAll || isProjectIndexRebuilding}
        >
            {isRebuildingAll ? t("settings.rebuilding") : t("settings.rebuildAllIndexes")}
        </button>
    </SettingRow>
    <SettingRow
        title={t("settings.refreshAllIndexes")}
        description={t("settings.refreshesChangedDocumentsFromTheRecentDocument")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleRefreshAll}
            disabled={!plugin || isRefreshingAll || isRebuildingAll || isProjectIndexRebuilding}
        >
            {isRefreshingAll ? t("settings.refreshing") : t("settings.refreshAllIndexes")}
        </button>
    </SettingRow>
</SettingSection>

<SettingSection title={t("settings.favoriteDocumentsIndex")} focusKey="index-favorites">
    <SettingRow
        title={t("settings.refreshTheFavoritesIndex")}
        description={t("settings.checkThatIndexedDocumentsStillExistAnd")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleFavoritesRefresh}
            disabled={!plugin || isFavoritesRefreshing}
        >
            {isFavoritesRefreshing ? t("settings.refreshing") : t("settings.refreshTheFavoritesIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(favoritesIndexStatus)}</span>
    </SettingRow>
    {#if favoritesIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{favoritesIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.documentReviewIndex")} focusKey="index-review">
    <SettingRow
        title={t("settings.refreshTheReviewIndex")}
        description={t("settings.checkThatIndexedDocumentsAndBlocksStill")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleReviewRefresh}
            disabled={!plugin || isReviewRefreshing}
        >
            {isReviewRefreshing ? t("settings.refreshing") : t("settings.refreshTheReviewIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(reviewDocsIndexStatus)}</span>
    </SettingRow>
    {#if reviewDocsIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{reviewDocsIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.taskIndex")} focusKey="index-tasks">
    <SettingRow
        title={t("settings.refreshFromRecentDocuments")}
        description={t("settings.refreshTheTaskIndexForChangedDocument")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleTaskRefresh}
            disabled={!plugin || isTaskRefreshing}
        >
            {isTaskRefreshing ? t("settings.refreshing") : t("settings.refreshTheTaskIndex")}
        </button>
    </SettingRow>
    <SettingRow
        title={t("settings.rebuildTheTaskIndex")}
        description={t("settings.scanTaskBlocksToRebuildTheLocal")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleTaskRebuild}
            disabled={!plugin || isTaskRebuilding}
        >
            {isTaskRebuilding ? t("settings.rebuilding") : t("settings.rebuildTheTaskIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(taskIndexStatus)}</span>
    </SettingRow>
    {#if taskIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{taskIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.heatmapIndex")} focusKey="index-heatmap">
    <SettingRow title={t("settings.rebuildRangeMonths")} description={t("settings.enterMonthsTheDefaultIs")}>
        <input
            type="number"
            class="control-xs"
            min="1"
            max="60"
            bind:value={heatmapRebuildMonths}
        />
    </SettingRow>
    <SettingRow
        title={t("settings.refreshFromRecentDocuments")}
        description={t("settings.refreshHeatmapContributionsForChangedDocumentRoot")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleHeatmapRefresh}
            disabled={!plugin || isHeatmapRefreshing}
        >
            {isHeatmapRefreshing ? t("settings.refreshing") : t("settings.refreshTheHeatmapIndex")}
        </button>
    </SettingRow>
    <SettingRow
        title={t("settings.rebuildTheHeatmapIndex")}
        description={t("settings.rebuildTheLocalHeatmapIndexForThe")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleHeatmapRebuild}
            disabled={!plugin || isHeatmapRebuilding}
        >
            {isHeatmapRebuilding ? t("settings.rebuilding") : t("settings.rebuildTheHeatmapIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(heatmapIndexStatus)}</span>
    </SettingRow>
    {#if heatmapIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{heatmapIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.statisticsIndex")}>
    <SettingRow
        title={t("settings.refreshFromRecentDocuments")}
        description={t("settings.refreshStatisticsForChangedDocumentRootIds")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleStatRefresh}
            disabled={!plugin || isStatRefreshing}
        >
            {isStatRefreshing ? t("settings.refreshing") : t("settings.refreshTheStatisticsIndex")}
        </button>
    </SettingRow>
    <SettingRow
        title={t("settings.rebuildTheStatisticsIndex")}
        description={t("settings.scanTheRequiredBlockFieldsAndRebuild")}
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleStatRebuild}
            disabled={!plugin || isStatRebuilding}
        >
            {isStatRebuilding ? t("settings.rebuilding") : t("settings.rebuildTheStatisticsIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(statIndexStatus)}</span>
    </SettingRow>
    {#if statIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{statIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.dailyNoteIndex")}>
    <SettingRow
        title={t("settings.refreshTheDailyNoteIndex")}
        description={t("settings.useSiyuanSDailyNoteDateAttribute")}
    >
        <button type="button" class="index-action-btn" onclick={handleEnhancedDiaryRefresh} disabled={!plugin || isEnhancedDiaryRefreshing}>
            {isEnhancedDiaryRefreshing ? t("settings.refreshing") : t("settings.refreshTheDailyNoteIndex")}
        </button>
    </SettingRow>
    <SettingRow
        title={t("settings.rebuildTheDailyNoteIndex")}
        description={t("settings.indexNotesInTheCurrentNotebookBy")}
    >
        <button type="button" class="index-action-btn" onclick={handleEnhancedDiaryRebuild} disabled={!plugin || isEnhancedDiaryRebuilding}>
            {isEnhancedDiaryRebuilding ? t("settings.rebuilding") : t("settings.rebuildTheDailyNoteIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{formatStatus(enhancedDiaryIndexStatus)}</span>
    </SettingRow>
    {#if enhancedDiaryIndexStatus.lastMessage}
        <SettingRow title={t("settings.lastMessage")}>
            <span class="index-status-text">{enhancedDiaryIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.enhancedDiaryProjectIndex")}>
    <SettingRow
        title={t("settings.rebuildTheEnhancedDiaryProjectIndex")}
        description={t("settings.updateTheProjectStructureThenLinkQuick")}
    >
        <button type="button" class="index-action-btn" onclick={handleProjectIndexRebuild} disabled={!plugin || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll}>
            {isProjectIndexRebuilding ? t("settings.rebuilding") : t("settings.rebuildTheEnhancedDiaryProjectIndex")}
        </button>
    </SettingRow>
    <SettingRow title={t("settings.lastStatus")}>
        <span class="index-status-text">{isProjectIndexRebuilding ? t("settings.rebuildingProjectStructureAndRecordLinks") : formatProjectIndexesStatus(projectIndexStatus, projectRecordIndexStatus)}</span>
    </SettingRow>
    {#if projectIndexStatus.lastStatus !== "success" && projectIndexStatus.lastMessage}
        <SettingRow title={t("settings.projectStructure")}>
            <span class="index-status-text">{projectIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
    {#if projectRecordIndexStatus.lastStatus !== "success" && projectRecordIndexStatus.lastMessage}<SettingRow title={t("settings.recordLinks")}><span class="index-status-text">{projectRecordIndexStatus.lastMessage}</span></SettingRow>{/if}
    {#if projectRecordIndexStatus.source === "enhanced-diary-project-record-incomplete"}
        <SettingRow title={t("settings.diagnostics")} description={t("settings.shareNoteIdsDatesStageReasonCodes")}>
            <button type="button" class="index-action-btn" onclick={handleCopyProjectRecordDiagnostics} disabled={!plugin || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll || isCopyingProjectRecordDiagnostics}>
                {isCopyingProjectRecordDiagnostics ? t("settings.copying") : t("settings.copyDiagnostics")}
            </button>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title={t("settings.dataMaintenance")} focusKey="maintenance-clean-empty-docs">
    <SettingRow settingId="homepage.indexing.clean-empty-docs" title={t("shell.button.cleanEmptyDocs")}>
        <button type="button" class="index-action-btn" onclick={() => openEmptyDocCleanerDialog(plugin)} disabled={!plugin}>
            {t("shell.button.cleanEmptyDocs")}
        </button>
    </SettingRow>
</SettingSection>

<style lang="scss">
    .index-action-btn {
        border: 1px solid var(--b3-border-color, rgba(127, 127, 127, 0.24));
        background: var(--b3-theme-background, #fff);
        color: var(--b3-theme-on-background, #1f2937);
        min-height: 30px;
        border-radius: 7px;
        padding: 4px 12px;
        font-size: 13px;
        cursor: pointer;
        transition: background-color 150ms ease, border-color 150ms ease;
    }

    .index-action-btn:hover:not(:disabled) {
        background: color-mix(in srgb, var(--b3-theme-primary, Highlight) 8%, var(--b3-theme-background, Canvas));
        border-color: color-mix(in srgb, var(--b3-theme-primary, Highlight) 36%, var(--b3-border-color, ButtonBorder));
    }

    .index-action-btn:focus-visible {
        outline: 2px solid var(--b3-theme-primary, Highlight);
        outline-offset: 2px;
    }

    .index-action-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .index-status-text {
        font-size: 12px;
        color: var(--b3-theme-on-surface, #5f6368);
    }
</style>
