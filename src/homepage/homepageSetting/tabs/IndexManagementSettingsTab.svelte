<script lang="ts">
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
            return "尚未执行";
        }
        const time = status.lastRunAt ? new Date(status.lastRunAt).toLocaleString() : "未知时间";
        const counts: string[] = [];
        if (typeof status.migratedCount === "number") counts.push(`${status.source === "enhanced-diary-project-record-incomplete" ? "保留关系" : "写入"} ${status.migratedCount}`);
        if (typeof status.refreshedCount === "number") counts.push(`刷新 ${status.refreshedCount}`);
        if (typeof status.removedCount === "number" && status.removedCount > 0) counts.push(`清理 ${status.removedCount}`);
        if (typeof status.skippedCount === "number" && status.skippedCount > 0) counts.push(`跳过 ${status.skippedCount}`);
        const countText = counts.length > 0 ? `（${counts.join("，")}）` : "";
        const label = status.source === "enhanced-diary-project-record-incomplete" ? "重建未完整"
            : status.source === "enhanced-diary-project-record-read-error" ? "读取失败"
            : status.source === "enhanced-diary-project-record-write-error" ? "写入失败"
            : status.lastStatus === "success" ? "成功" : status.lastStatus === "error" ? "失败" : "未执行";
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
            const projectCount = typeof project.migratedCount === "number" ? `项目 ${project.migratedCount} 个` : "项目结构已更新";
            return `完整成功 · ${projectCount}，项目关联记录 ${records.migratedCount ?? 0} 条 · ${formatStatus(records)}`;
        }
        return `项目结构：${formatStatus(project)}；记录关联：${formatStatus(records)}`;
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
                    lastMessage: `${realStatStatus.message} 文档贡献 ${realStatStatus.docsCount} 项。`,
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
                    lastMessage: error instanceof Error ? error.message : "日记索引状态读取失败。",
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
            projectIndexStatus = { lastStatus: "error", lastMessage: error instanceof Error ? error.message : "项目配置读取失败。" };
            projectRecordIndexStatus = { lastStatus: "idle", lastMessage: "项目记录阶段未执行，已保留历史关联。" };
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
            if (isActive) showMessage("诊断摘要已复制，不含日记正文或项目内容。");
        } catch { if (isActive) showMessage("诊断摘要读取或复制失败，请重试。", 5000, "error"); }
        finally { if (isActive) isCopyingProjectRecordDiagnostics = false; }
    }
</script>

<SettingSection title="检索总操作">
    <SettingRow
        title="一键重建所有检索"
        description="对所有组件索引执行全量重建。重建会执行用户可感知的索引建设 SQL，只在你点击时执行，用于建立或重建本地索引。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleRebuildAll}
            disabled={!plugin || isRebuildingAll || isRefreshingAll || isProjectIndexRebuilding}
        >
            {isRebuildingAll ? "重建中..." : "一键重建所有检索"}
        </button>
    </SettingRow>
    <SettingRow
        title="一键刷新所有检索"
        description="基于最近文档快照，只更新变动文档，不做全库扫描。刷新只做本地索引校验和最近文档增量。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleRefreshAll}
            disabled={!plugin || isRefreshingAll || isRebuildingAll || isProjectIndexRebuilding}
        >
            {isRefreshingAll ? "刷新中..." : "一键刷新所有检索"}
        </button>
    </SettingRow>
</SettingSection>

<SettingSection title="收藏文档索引" focusKey="index-favorites">
    <SettingRow
        title="刷新收藏索引"
        description="检查收藏索引中的文档是否仍然存在，并移除已失效的记录。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleFavoritesRefresh}
            disabled={!plugin || isFavoritesRefreshing}
        >
            {isFavoritesRefreshing ? "刷新中..." : "刷新收藏索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(favoritesIndexStatus)}</span>
    </SettingRow>
    {#if favoritesIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{favoritesIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="复习文档索引" focusKey="index-review">
    <SettingRow
        title="刷新复习索引"
        description="检查复习索引中的文档和内容块是否仍然存在，并移除已失效的记录。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleReviewRefresh}
            disabled={!plugin || isReviewRefreshing}
        >
            {isReviewRefreshing ? "刷新中..." : "刷新复习索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(reviewDocsIndexStatus)}</span>
    </SettingRow>
    {#if reviewDocsIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{reviewDocsIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="任务索引" focusKey="index-tasks">
    <SettingRow
        title="刷新最近文档增量索引"
        description="基于最近文档快照，只对变动文档按 root_id 精确刷新任务索引，不做全库扫描。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleTaskRefresh}
            disabled={!plugin || isTaskRefreshing}
        >
            {isTaskRefreshing ? "刷新中..." : "刷新任务增量索引"}
        </button>
    </SettingRow>
    <SettingRow
        title="重建任务索引"
        description="扫描任务块，重建本地任务索引。只在你点击时执行，用于建立或重建本地索引。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleTaskRebuild}
            disabled={!plugin || isTaskRebuilding}
        >
            {isTaskRebuilding ? "重建中..." : "重建任务索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(taskIndexStatus)}</span>
    </SettingRow>
    {#if taskIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{taskIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="热力图索引" focusKey="index-heatmap">
    <SettingRow title="重建范围（月）" description="设置热力图重建的月份范围，默认 12 个月（1-60）">
        <input
            type="number"
            class="control-xs"
            min="1"
            max="60"
            bind:value={heatmapRebuildMonths}
        />
    </SettingRow>
    <SettingRow
        title="刷新最近文档增量索引"
        description="基于最近文档快照，只对变动文档按 root_id 精确刷新热力图贡献，不做全库扫描。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleHeatmapRefresh}
            disabled={!plugin || isHeatmapRefreshing}
        >
            {isHeatmapRefreshing ? "刷新中..." : "刷新热力图增量索引"}
        </button>
    </SettingRow>
    <SettingRow
        title="重建热力图索引"
        description="按当前范围重建本地热力图索引。只在你点击时执行，用于建立或重建本地索引。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleHeatmapRebuild}
            disabled={!plugin || isHeatmapRebuilding}
        >
            {isHeatmapRebuilding ? "重建中..." : "重建热力图索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(heatmapIndexStatus)}</span>
    </SettingRow>
    {#if heatmapIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{heatmapIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="统计卡片索引">
    <SettingRow
        title="刷新最近文档增量索引"
        description="基于最近文档快照，只对变动文档按 root_id 精确刷新统计贡献，不做全库扫描。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleStatRefresh}
            disabled={!plugin || isStatRefreshing}
        >
            {isStatRefreshing ? "刷新中..." : "刷新统计增量索引"}
        </button>
    </SettingRow>
    <SettingRow
        title="重建统计索引"
        description="手动扫描 blocks 表必要字段，重建本地统计索引。只在你点击时执行，用于建立或重建本地索引。"
    >
        <button
            type="button"
            class="index-action-btn"
            onclick={handleStatRebuild}
            disabled={!plugin || isStatRebuilding}
        >
            {isStatRebuilding ? "重建中..." : "重建统计索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(statIndexStatus)}</span>
    </SettingRow>
    {#if statIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{statIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="日记基础索引">
    <SettingRow
        title="刷新日记索引"
        description="通过思源官方日记日期属性识别日记，不要求强化模板；只处理当前日记笔记本中的最近变动文档。"
    >
        <button type="button" class="index-action-btn" onclick={handleEnhancedDiaryRefresh} disabled={!plugin || isEnhancedDiaryRefreshing}>
            {isEnhancedDiaryRefreshing ? "刷新中..." : "刷新日记索引"}
        </button>
    </SettingRow>
    <SettingRow
        title="重建日记索引"
        description="只按当前笔记本的官方日记日期属性识别；普通日记无需强化模板，不扫描全库正文。"
    >
        <button type="button" class="index-action-btn" onclick={handleEnhancedDiaryRebuild} disabled={!plugin || isEnhancedDiaryRebuilding}>
            {isEnhancedDiaryRebuilding ? "重建中..." : "重建日记索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{formatStatus(enhancedDiaryIndexStatus)}</span>
    </SettingRow>
    {#if enhancedDiaryIndexStatus.lastMessage}
        <SettingRow title="最近消息">
            <span class="index-status-text">{enhancedDiaryIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="强化日记项目索引">
    <SettingRow
        title="重建强化日记项目索引"
        description="先更新项目及子项目结构，再建立日记快速记录与项目之间的关联。普通日记自动跳过，不要求使用强化模板。"
    >
        <button type="button" class="index-action-btn" onclick={handleProjectIndexRebuild} disabled={!plugin || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll}>
            {isProjectIndexRebuilding ? "重建中..." : "重建强化日记项目索引"}
        </button>
    </SettingRow>
    <SettingRow title="最近状态">
        <span class="index-status-text">{isProjectIndexRebuilding ? "正在依次重建项目结构和记录关联..." : formatProjectIndexesStatus(projectIndexStatus, projectRecordIndexStatus)}</span>
    </SettingRow>
    {#if projectIndexStatus.lastStatus !== "success" && projectIndexStatus.lastMessage}
        <SettingRow title="项目结构阶段">
            <span class="index-status-text">{projectIndexStatus.lastMessage}</span>
        </SettingRow>
    {/if}
    {#if projectRecordIndexStatus.lastStatus !== "success" && projectRecordIndexStatus.lastMessage}<SettingRow title="记录关联阶段"><span class="index-status-text">{projectRecordIndexStatus.lastMessage}</span></SettingRow>{/if}
    {#if projectRecordIndexStatus.source === "enhanced-diary-project-record-incomplete"}
        <SettingRow title="诊断摘要" description="仅包含日记 ID、日期、失败阶段、原因代码和缺失字段路径，可复制给开发者排查。">
            <button type="button" class="index-action-btn" onclick={handleCopyProjectRecordDiagnostics} disabled={!plugin || isProjectIndexRebuilding || isRebuildingAll || isRefreshingAll || isCopyingProjectRecordDiagnostics}>
                {isCopyingProjectRecordDiagnostics ? "复制中..." : "复制诊断摘要"}
            </button>
        </SettingRow>
    {/if}
</SettingSection>

<SettingSection title="数据维护" focusKey="maintenance-clean-empty-docs">
    <SettingRow title="清理空文档">
        <button type="button" class="index-action-btn" onclick={() => openEmptyDocCleanerDialog(plugin)} disabled={!plugin}>
            清理空文档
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
