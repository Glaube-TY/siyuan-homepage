import { getHostI18n } from "@/i18n/pluginI18n";
import type { I18n } from "@/i18n/createI18n";
import type { EnhancedDiaryPeriod } from "../enhancedDiaryTypes";
import type { EnhancedDiaryWorkspaceTask } from "./enhancedDiaryWorkspaceTaskService";
import type { EnhancedDiaryWorkspaceReviewCard } from "./enhancedDiaryWorkspaceViewModel";
import type { EnhancedDiaryWorkspaceRecord } from "./enhancedDiaryWorkspaceRecordService";

export interface EnhancedDiaryWorkspaceNotification {
    id: string;
    type: "overdue_task" | "migration_suggestion" | "review_due" | "template_missing" | "project_relation" | "project_index";
    level: "info" | "warning" | "danger";
    title: string;
    description: string;
    relatedTaskId?: string;
    relatedDocId?: string;
    relatedRecordId?: string;
    relationEntityKind?: "task" | "record";
    /** 仅复盘类通知携带，用于在面板中精确查找对应 ReviewCard */
    reviewPeriod?: EnhancedDiaryPeriod;
    action?:
        | "open_doc"
        | "migrate_task"
        | "append_template"
        | "append_review_template"
        | "create_or_open_review"
        | "complete_review"
        | "skip_review"
        | "repair_project_relation"
        | "rebuild_project_index";
}

export function buildWorkspaceNotifications(params: {
    translate?: I18n["t"];
    tasks: EnhancedDiaryWorkspaceTask[];
    templateValid: boolean;
    missingSections: string[];
    todayDocId?: string;
    reviewCards: EnhancedDiaryWorkspaceReviewCard[];
    taskManagementEnabled?: boolean;
    records?: EnhancedDiaryWorkspaceRecord[];
    projectIndexComplete?: boolean;
    projectRecordIndexComplete?: boolean;
}): EnhancedDiaryWorkspaceNotification[] {
    const { translate } = params;
    const notifications: EnhancedDiaryWorkspaceNotification[] = [];
    const taskManagementEnabled = params.taskManagementEnabled !== false;

    function relationMessage(status: string, label: string): { title: string; description: string } | null {
        if (status === "missing_visible_reference") return { title: translate?.("workspaces.diary.missingDiaryLink", { value1: label }) ?? getHostI18n().t("notifications.business.projectReferenceIsMissingFor", { value1: String(label) }), description: translate?.("workspaces.diary.existingProjectLink") ?? getHostI18n().t("notifications.business.projectRelationshipStillExistsRestoreItsReferenceInTheDiary") };
        if (status === "missing_hidden_relation") return { title: translate?.("workspaces.diary.unlinkedDiaryReference", { value1: label }) ?? getHostI18n().t("notifications.business.onlyAVisibleProjectReferenceExistsFor", { value1: String(label) }), description: translate?.("workspaces.diary.newProjectLink") ?? getHostI18n().t("notifications.business.useThisReferenceToLinkTheProjectOrRemoveThe") };
        if (status === "target_mismatch") return { title: translate?.("workspaces.diary.conflictingDiaryLink", { value1: label }) ?? getHostI18n().t("notifications.business.projectReferencesDisagreeFor", { value1: String(label) }), description: translate?.("workspaces.diary.projectLinkMismatch") ?? getHostI18n().t("notifications.business.diaryReferenceAndSavedLinkPointToDifferentProjectsChoose") };
        if (status === "invalid_target") return { title: translate?.("workspaces.diary.invalidDiaryProject", { value1: label }) ?? getHostI18n().t("notifications.business.linkedProjectForIsNoLongerAvailable", { value1: String(label) }), description: translate?.("workspaces.diary.deletedProjectLink") ?? getHostI18n().t("notifications.business.projectMayHaveBeenRemovedOrMovedChooseAnotherProject") };
        return null;
    }

    params.tasks.forEach((task) => {
        const message = relationMessage(task.projectRelationStatus, translate?.("workspaces.diary.taskReference", { value1: task.taskname }) ?? getHostI18n().t("workspaces.diary.taskReference", { value1: String(task.taskname) }));
        if (message) notifications.push({ id: `project-relation-task-${task.blockId}`, type: "project_relation", level: "warning", ...message, relatedTaskId: task.blockId, relationEntityKind: "task", action: "repair_project_relation" });
    });
    (params.records || []).forEach((record) => {
        const message = relationMessage(record.projectRelationStatus, translate?.("workspaces.diary.entryReference") ?? getHostI18n().t("workspaces.diary.entryReference"));
        if (message && record.headingBlockId) notifications.push({ id: `project-relation-record-${record.headingBlockId}`, type: "project_relation", level: "warning", ...message, relatedRecordId: record.headingBlockId, relatedDocId: record.docId, relationEntityKind: "record", action: "repair_project_relation" });
    });
    if (params.projectIndexComplete === false) notifications.push({ id: "project-index-incomplete", type: "project_index", level: "warning", title: translate?.("workspaces.diary.indexIncomplete") ?? getHostI18n().t("notifications.business.projectIndexIsIncomplete"), description: translate?.("workspaces.diary.rebuildProjectIndex") ?? getHostI18n().t("notifications.business.rebuildTheProjectIndexInSearchManagement"), action: "rebuild_project_index" });
    if (params.projectRecordIndexComplete === false) notifications.push({ id: "project-record-index-incomplete", type: "project_index", level: "info", title: translate?.("workspaces.diary.entryIndexIncomplete") ?? getHostI18n().t("notifications.business.projectHistoryIndexIsIncomplete"), description: translate?.("workspaces.diary.rebuildEntryIndex") ?? getHostI18n().t("notifications.business.recentDataIsAvailableRebuildTheFullIndexInSearch"), action: "rebuild_project_index" });

    if (taskManagementEnabled) {
        params.tasks
            .filter((task) => task.isOverdue)
            .slice(0, 20)
            .forEach((task) => {
            notifications.push({
                id: `overdue-${task.blockId}`,
                type: "overdue_task",
                level: "danger",
                title: translate?.("workspaces.diary.overdueTaskNotice", { value1: task.taskname }) ?? getHostI18n().t("workspaces.diary.overdueTaskNotice", { value1: String(task.taskname) }),
                description: task.deadline
                    ? translate?.("workspaces.diary.overdueTaskDueDate", { value1: task.deadline }) ?? getHostI18n().t("notifications.business.dueReviewThisTaskSoon", { value1: String(task.deadline) })
                    : translate?.("workspaces.diary.taskWasOverdue") ?? getHostI18n().t("workspaces.diary.taskWasOverdue"),
                relatedTaskId: task.blockId,
                relatedDocId: task.sourceDocId,
                action: "open_doc",
            });
        });

    params.tasks
        .filter((task) => task.shouldMigrate)
        .slice(0, 20)
        .forEach((task) => {
            notifications.push({
                id: `migrate-${task.blockId}`,
                type: "migration_suggestion",
                level: "warning",
                title: translate?.("workspaces.diary.carryOverNotice", { value1: task.taskname }) ?? getHostI18n().t("notifications.business.suggestedMove", { value1: String(task.taskname) }),
                description: task.sourceDate
                    ? translate?.("workspaces.diary.carryOverSource", { value1: task.sourceDate }) ?? getHostI18n().t("notifications.business.moveThisTaskFromTheDiaryToTodaySDiary", { value1: String(task.sourceDate) })
                    : translate?.("workspaces.diary.moveTaskToToday") ?? getHostI18n().t("notifications.business.moveThisTaskToTodaySDiary"),
                relatedTaskId: task.blockId,
                relatedDocId: task.sourceDocId,
                action: "migrate_task",
            });
        });
    }

    if (params.todayDocId && !params.templateValid) {
        notifications.push({
            id: "template-missing-today",
            type: "template_missing",
            level: "warning",
            title: translate?.("workspaces.diary.todayTemplateMissing") ?? getHostI18n().t("notifications.business.todaySDiaryTemplateIsIncomplete"),
            description: getHostI18n().t("notifications.business.missingEditingIsUnavailable", { value1: String(params.missingSections.slice(0, 4).join("、")), value2: String(params.missingSections.length > 4 ? getHostI18n().t("notifications.business.andOtherBlocks") : "") }),
            relatedDocId: params.todayDocId,
            action: "append_template",
        });
    }

    params.reviewCards
        .filter((card) =>
            ["not_created", "missing_template", "pending", "overdue"].includes(card.status)
        )
        .forEach((card) => {
            // 用 period + dateOrRange 组合 id，避免历史/当前同周期冲突
            const notifId = `review-${card.period}-${card.dateOrRange}`;

            let action: EnhancedDiaryWorkspaceNotification["action"];
            if (card.status === "not_created") {
                action = "create_or_open_review";
            } else if (card.status === "missing_template") {
                action = "append_review_template";
            } else {
                // pending / overdue
                action = "complete_review";
            }

            notifications.push({
                id: notifId,
                type: "review_due",
                level: card.status === "overdue" ? "warning" : "info",
                title: `${card.title}：${card.statusLabel}`,
                description: translate?.("workspaces.diary.reviewNeedsAttention", { value1: card.dateOrRange }) ?? getHostI18n().t("notifications.business.needsAttention", { value1: String(card.dateOrRange) }),
                relatedDocId: card.docId,
                reviewPeriod: card.period,
                action,
            });
        });

    return notifications;
}
