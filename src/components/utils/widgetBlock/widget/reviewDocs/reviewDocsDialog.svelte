<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import {
        getReviewTargetInfo,
        markReviewTarget,
        readCurrentReviewAttrs,
        updateReviewTarget,
    } from "./reviewDocs";
    import {
        DEFAULT_REVIEW_INTERVALS_TEXT,
        addDaysFromToday,
        parseIntervalsText,
        toLocalDateString,
    } from "./reviewDocsSchedule";
    import type { ReviewPlanType, ReviewPriority, ReviewTargetInfo, ReviewTargetType } from "./reviewDocsTypes";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        plugin: any;
        targetId: string;
        targetType: ReviewTargetType;
        mode?: "create" | "edit";
        defaultIntervalsText?: string;
        close: () => void;
        onSaved?: () => void;
    }

    let {
        plugin,
        targetId,
        targetType,
        mode = "create",
        defaultIntervalsText = DEFAULT_REVIEW_INTERVALS_TEXT,
        close,
        onSaved = () => {},
    }: Props = $props();

    let isLoading = $state(true);
    let isSaving = $state(false);
    let targetInfo = $state<ReviewTargetInfo | null>(null);
    let nextDate = $state(toLocalDateString());
    let plan = $state<Exclude<ReviewPlanType, "">>("manual");
    let intervalsText = $state(DEFAULT_REVIEW_INTERVALS_TEXT);
    let category = $state("");
    let priority = $state<Exclude<ReviewPriority, "">>("medium");
    let note = $state("");

    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);

    onMount(() => subscribeHomepageEntitlement((snapshot) => {
        advancedEnabled = snapshot.advanced;
    }));

    onMount(async () => {
        try {
            intervalsText = defaultIntervalsText || DEFAULT_REVIEW_INTERVALS_TEXT;
            targetInfo = await getReviewTargetInfo(targetId, targetType);
            const attrs = await readCurrentReviewAttrs(targetId);
            if (attrs) {
                nextDate = attrs.nextDate || nextDate;
                plan = attrs.plan || "manual";
                intervalsText = attrs.intervals.length > 0
                    ? attrs.intervals.join(",")
                    : intervalsText;
                category = attrs.category || "";
                priority = attrs.priority || "medium";
                note = attrs.note || "";
            }
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.review.couldNotLoadTheItemForReview"), 4000);
        } finally {
            isLoading = false;
        }
    });

    function setQuickDate(days: number) {
        nextDate = addDaysFromToday(days);
    }

    async function saveReviewPlan() {
        if (!advancedEnabled) {
            showMessage(workspaceMessage("workspaces.review.documentReviewRequiresAdvancedMembership"), 3000);
            return;
        }
        if (!nextDate) {
            showMessage(workspaceMessage("workspaces.review.chooseAReviewDate"), 3000);
            return;
        }

        let intervals: number[] = [];
        try {
            intervals = plan === "manual" ? [] : parseIntervalsText(intervalsText);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.review.invalidIntervalFormat"), 4000);
            return;
        }

        isSaving = true;
        try {
            const input = {
                nextDate,
                note,
                category,
                priority,
                plan,
                intervals,
            };
            const result = mode === "edit"
                ? await updateReviewTarget({
                    targetId,
                    targetType,
                    input,
                })
                : await markReviewTarget({
                    targetId,
                    targetType,
                    input,
                });

            showMessage(result.logWarning ? workspaceMessage("workspaces.review.theReviewIsCompleteButTheActivity", { value1: String(result.message), value2: String(result.logWarning) }) : result.message, 4000);
            onSaved();
            close();
        } catch (error) {
            showMessage(error instanceof Error ? error.message : workspaceMessage("workspaces.review.couldNotSaveTheReviewPlan"), 4000);
        } finally {
            isSaving = false;
        }
    }
</script>

<div class="review-docs-dialog">
    <div class="dialog-header">
        {#if targetInfo}
            <p class="dialog-target-info">{targetInfo.type === "doc" ? workspaceMessage("widget.viz.document") : workspaceMessage("workspaces.review.block")} · {targetInfo.title}</p>
        {/if}
    </div>

    {#if !advancedEnabled}
        <div class="lock-panel">
            {workspaceMessage("workspaces.review.activateAdvancedMembershipToChangeReviewProperties")}
        </div>
    {:else if isLoading}
        <div class="loading">{workspaceMessage("mobile.loading")}</div>
    {:else}
        <div class="form-grid">
            <label class="field">
                <span>{workspaceMessage("workspaces.review.reviewDate")}</span>
                <input type="date" bind:value={nextDate} />
            </label>

            <div class="quick-dates" aria-label={workspaceMessage("workspaces.review.dateShortcuts")}>
                <button type="button" onclick={() => setQuickDate(0)}>{workspaceMessage("workspaces.calendar.today")}</button>
                <button type="button" onclick={() => setQuickDate(1)}>{workspaceMessage("workspaces.review.tomorrow")}</button>
                <button type="button" onclick={() => setQuickDate(3)}>{workspaceMessage("workspaces.review.inThreeDays")}</button>
                <button type="button" onclick={() => setQuickDate(7)}>{workspaceMessage("workspaces.review.inOneWeek")}</button>
            </div>

            <label class="field">
                <span>{workspaceMessage("workspaces.review.reviewPlan")}</span>
                <select bind:value={plan}>
                    <option value="manual">{workspaceMessage("workspaces.review.manualPlan")}</option>
                    <option value="ebbinghaus">{workspaceMessage("workspaces.review.ebbinghaus")}</option>
                    <option value="custom">{workspaceMessage("workspaces.review.customIntervals")}</option>
                </select>
            </label>

            {#if plan !== "manual"}
                <label class="field">
                    <span>{workspaceMessage("workspaces.review.intervalInDays")}</span>
                    <input type="text" bind:value={intervalsText} placeholder="0,1,2,4,7,15,30,60" />
                </label>
            {/if}

            <label class="field">
                <span>{workspaceMessage("workspaces.review.category2")}</span>
                <input type="text" bind:value={category} placeholder={workspaceMessage("workspaces.review.forExampleClassPaperOrProject")} />
            </label>

            <label class="field">
                <span>{workspaceMessage("widget.tasks.priority")}</span>
                <select bind:value={priority}>
                    <option value="high">{workspaceMessage("settings.high")}</option>
                    <option value="medium">{workspaceMessage("settings.medium")}</option>
                    <option value="low">{workspaceMessage("settings.low")}</option>
                </select>
            </label>

            <label class="field field-full">
                <span>{workspaceMessage("workspaces.calendar.notes")}</span>
                <textarea bind:value={note} rows="4" placeholder={workspaceMessage("workspaces.review.whatShouldYouFocusOnInThis")}></textarea>
            </label>
        </div>
    {/if}

    <div class="dialog-actions">
        <button type="button" class="secondary" onclick={close}>{workspaceMessage("common.cancel")}</button>
        <button type="button" class="primary" disabled={isSaving || isLoading || !advancedEnabled} onclick={saveReviewPlan}>
            {isSaving ? workspaceMessage("workspaces.review.saving") : workspaceMessage("common.save")}
        </button>
    </div>
</div>

<style lang="scss">
    .review-docs-dialog {
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: 100%;
        max-width: none;
        box-sizing: border-box;
        padding: 16px;
        color: var(--b3-theme-on-surface, #222);

        .dialog-header {
            display: flex;
            justify-content: flex-start;
            gap: 12px;
            border-bottom: 1px solid var(--b3-border-color, #e5e7eb);
            padding-bottom: 10px;
        }

        .dialog-target-info {
            margin: 0;
            font-size: 13px;
            opacity: 0.78;
            line-height: 1.5;
        }

        .lock-panel,
        .loading {
            padding: 18px;
            border: 1px dashed var(--b3-border-color, #d1d5db);
            border-radius: 8px;
            background: var(--b3-theme-surface, #fff);
            font-size: 13px;
            line-height: 1.6;
        }

        .form-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }

        .field {
            display: flex;
            flex-direction: column;
            gap: 6px;
            min-width: 0;
        }

        .field-full {
            grid-column: 1 / -1;
        }

        .field span {
            font-size: 12px;
            font-weight: 600;
            opacity: 0.78;
        }

        input,
        select,
        textarea {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
            border: 1px solid var(--b3-border-color, #d1d5db);
            border-radius: 6px;
            background: var(--b3-theme-background, #fff);
            color: var(--b3-theme-on-surface, #222);
            font-size: 13px;
            padding: 7px 9px;
            outline: none;
        }

        textarea {
            resize: vertical;
            min-height: 88px;
        }

        .quick-dates {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 6px;
            align-self: end;
        }

        button {
            border: 1px solid var(--b3-border-color, #d1d5db);
            border-radius: 6px;
            background: var(--b3-theme-surface, #fff);
            color: var(--b3-theme-on-surface, #222);
            cursor: pointer;
            font-size: 13px;
            padding: 7px 10px;
        }

        button:hover:not(:disabled) {
            background: var(--b3-list-hover, #f3f4f6);
        }

        button:disabled {
            opacity: 0.55;
            cursor: not-allowed;
        }

        .dialog-actions {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            border-top: 1px solid var(--b3-border-color, #e5e7eb);
            padding-top: 12px;
        }

        .primary {
            color: var(--b3-theme-on-primary, #fff);
            background: var(--b3-theme-primary, #3578e5);
            border-color: var(--b3-theme-primary, #3578e5);
        }

        .secondary {
            background: transparent;
        }

        @media (max-width: 640px) {
            .form-grid {
                grid-template-columns: 1fr;
            }

            .quick-dates {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
        }
    }
</style>
