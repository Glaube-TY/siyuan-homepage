<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import NotebookMultiSelectRow from "../../shared/NotebookMultiSelectRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import type { NotebookOption } from "../common/componentMigrationTypes";
    import { openReviewNotifySettingsDialog } from "@/features/review-notify";
    const { t: workspaceMessage } = useI18n();

    let {
        advancedEnabled = false,
        reviewDocsTitle = $bindable("📚复习文档"),
        reviewDocsLimit = $bindable(20),
        reviewDocsDefaultView = $bindable("due"),
        reviewDocsShowFuture = $bindable(true),
        reviewDocsFutureDays = $bindable(7),
        reviewDocsShowDocs = $bindable(true),
        reviewDocsShowBlocks = $bindable(true),
        reviewDocsShowNote = $bindable(true),
        reviewDocsShowPath = $bindable(true),
        reviewDocsShowStats = $bindable(true),
        reviewDocsSortBy = $bindable("dueAsc"),
        reviewDocsShowFloatDoc = $bindable(true),
        reviewDocsFloatDocShowTime = $bindable(0.1),
        reviewDocsDefaultIntervals = $bindable("0,1,2,4,7,15,30,60"),
        reviewDocsSelectedNotebookIds = $bindable<NotebookOption[]>([]),
        notebooks = [],
    } = $props();
</script>

{#if advancedEnabled}
    <SettingSection title={workspaceMessage("widget.reviewDocs.title")}>
        <SettingRow title={workspaceMessage("widget.latestDocs.settings.title")}>
            <input type="text" bind:value={reviewDocsTitle} class="control-full" />
        </SettingRow>

        <SettingRow
            title={workspaceMessage("widget.time.sharedOnThisDevice")}
            description={workspaceMessage("workspaces.review.plansUseTheLocalIndexReviewActivity")}
        />

        <SettingRow title={workspaceMessage("workspaces.review.itemLimit")}>
            <input
                type="number"
                min="1"
                max="100"
                bind:value={reviewDocsLimit}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.defaultView")}>
            <select bind:value={reviewDocsDefaultView} class="control-md">
                <option value="due">{workspaceMessage("workspaces.review.due")}</option>
                <option value="today">{workspaceMessage("workspaces.habits.today")}</option>
                <option value="overdue">{workspaceMessage("widget.tasks.overdue")}</option>
                <option value="future">{workspaceMessage("workspaces.review.upcoming")}</option>
                <option value="all">{workspaceMessage("mobile.all")}</option>
            </select>
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.defaultSort")}>
            <select bind:value={reviewDocsSortBy} class="control-md">
                <option value="dueAsc">{workspaceMessage("workspaces.review.dueFirst")}</option>
                <option value="priorityDesc">{workspaceMessage("workspaces.review.priorityFirst")}</option>
                <option value="updatedDesc">{workspaceMessage("workspaces.review.recentlyUpdated")}</option>
                <option value="createdDesc">{workspaceMessage("workspaces.review.recentlyMarked")}</option>
                <option value="reviewCountAsc">{workspaceMessage("workspaces.review.fewestReviewsFirst")}</option>
            </select>
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("workspaces.review.itemsToShow")}>
        <SettingRow title={workspaceMessage("workspaces.review.showDocuments")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowDocs} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.showBlocks")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowBlocks} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.showUpcomingItems")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowFuture} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.upcomingDays")}>
            <input
                type="number"
                min="1"
                max="365"
                bind:value={reviewDocsFutureDays}
                class="control-xs"
            />
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("workspaces.review.listDetails")}>
        <SettingRow title={workspaceMessage("workspaces.review.showNotes")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowNote} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.showPath")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowPath} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.showStatistics")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowStats} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.enableHoverPreview")}>
            <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={reviewDocsShowFloatDoc} />
        </SettingRow>

        <SettingRow title={workspaceMessage("workspaces.review.hoverPreviewDelay")}>
            <input
                type="number"
                min="0"
                max="5"
                step="0.1"
                bind:value={reviewDocsFloatDocShowTime}
                class="control-xs"
            />
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("workspaces.review.defaultReviewPlan")}>
        <SettingRow
            title={workspaceMessage("workspaces.review.defaultEbbinghausIntervals")}
            description={workspaceMessage("workspaces.review.enterUpTo20NonnegativeIntegersSeparated")}
        >
            <input
                type="text"
                bind:value={reviewDocsDefaultIntervals}
                class="control-full"
                placeholder="0,1,2,4,7,15,30,60"
            />
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("mobile.catalog.reviewAlerts")}>
        <SettingRow title={workspaceMessage("widget.time.globalNotificationRules")} description={workspaceMessage("workspaces.review.reviewWidgetsAndMobileDevicesShareThe")}>
            <button type="button" class="b3-button b3-button--text" onclick={() => openReviewNotifySettingsDialog(advancedEnabled)}>{workspaceMessage("workspaces.review.openReviewReminderSettings")}</button>
        </SettingRow>
    </SettingSection>

    <SettingSection title={workspaceMessage("widget.tasks.taskScope")}>
        <NotebookMultiSelectRow
            title={workspaceMessage("workspaces.review.notebooks")}
            description={workspaceMessage("workspaces.review.leaveBlankForAllNotebooksSelectNotebooks")}
            notebooks={notebooks}
            bind:selected={reviewDocsSelectedNotebookIds}
            placeholder={workspaceMessage("widget.docs.chooseNotebooks")}
        />
    </SettingSection>
{:else}
    <AdvancedFeatureLock
        title={workspaceMessage("widget.reviewDocs.title")}
        subtitle={workspaceMessage("workspaces.review.setReviewDatesForDocumentsAndBlocks")}
        icon="review"
        features={[workspaceMessage("workspaces.review.documentAndBlockReviewPlans"), workspaceMessage("workspaces.review.ebbinghausOrCustomIntervals"), workspaceMessage("workspaces.review.activityLogAndStatistics")]}
        highlights={[workspaceMessage("workspaces.review.reviewReminders"), workspaceMessage("workspaces.review.blockProperties"), workspaceMessage("workspaces.review.localActivityLog")]}
    />
{/if}
