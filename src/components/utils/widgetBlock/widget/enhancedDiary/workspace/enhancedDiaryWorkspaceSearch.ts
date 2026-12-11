import type { I18n } from "@/i18n/createI18n";
import type { EnhancedDiaryWorkspaceState } from "./enhancedDiaryWorkspaceData";
import type { EnhancedDiaryWorkspaceTask } from "./enhancedDiaryWorkspaceTaskService";
import type { GoRecordsOptions } from "./enhancedDiaryWorkspaceNavigation";

export interface WorkspaceCommand {
    id: string;
    title: string;
    description: string;
    group: string;
    keywords?: string[];
    disabled?: boolean;
    run: () => void | Promise<void>;
}

interface WorkspaceSearchActions {
    onOpenTask: (task: EnhancedDiaryWorkspaceTask) => void;
    onOpenRecord: (options: GoRecordsOptions) => void;
    onOpenProject: (projectTargetId: string) => void;
    onOpenNotification: (notificationId: string) => void;
    onGoReview: () => void;
    onOpenDoc: (docId?: string) => void;
}

export function searchWorkspaceContent(
    query: string,
    workspaceState: EnhancedDiaryWorkspaceState,
    taskManagementEnabled: boolean,
    translate: I18n["t"],
    searchActions: WorkspaceSearchActions,
): WorkspaceCommand[] {
    const keyword = query.trim().toLowerCase();
    if (keyword.length < 2) return [];

    const matches = (...searchFields: unknown[]): boolean =>
        searchFields.some((searchField) => String(searchField || "").toLowerCase().includes(keyword));
    const matchingCommands: WorkspaceCommand[] = [];

    if (taskManagementEnabled) {
        workspaceState.tasks.forEach((task) => {
            if (!matches(task.taskname, task.tags.join(" "), task.projectPath?.join(" / "), task.sourceDate, task.sourceDocTitle, task.markdown)) return;
            matchingCommands.push({
                id: `task-${task.blockId}`,
                group: translate("workspaces.diary.tasks5"),
                title: task.taskname,
                description: [task.sourceDate, task.deadline ? translate("workspaces.diary.taskDueAt", { value1: task.deadline }) : "", task.tags.map((tag) => `#${tag}#`).join(" ")]
                    .filter(Boolean)
                    .join(" · "),
                run: () => searchActions.onOpenTask(task),
            });
        });
    }

    [...workspaceState.records, ...workspaceState.historyRecords].forEach((record) => {
        if (!matches(record.headingTitle, record.content, record.categoryTitle, record.date, record.docTitle)) return;
        const recordId = record.id || `${record.docId}-${record.headingTitle}`;
        matchingCommands.push({
            id: `record-${recordId}`,
            group: translate("workspaces.diary.entries"),
            title: record.headingTitle,
            description: [record.date, record.categoryTitle, record.tags.map((tag) => `#${tag}#`).join(" "), record.projectPath?.join(" / "), record.content.slice(0, 60)]
                .filter(Boolean)
                .join(" · "),
            run: () => searchActions.onOpenRecord(record.date === workspaceState.today
                ? { mode: "today", recordId }
                : { mode: "history", date: record.date || "", recordId }),
        });
    });

    if (taskManagementEnabled) {
        const projectTargets = [
            ...Object.values(workspaceState.projectIndex.roots).map((root) => ({ id: root.id, title: root.title, path: [root.title] })),
            ...Object.values(workspaceState.projectIndex.nodes).map((node) => ({
                id: node.id,
                title: node.title,
                path: [...node.ancestorTargetIds.map((targetId) => workspaceState.projectIndex.roots[targetId]?.title || workspaceState.projectIndex.nodes[targetId]?.title).filter(Boolean), node.title],
            })),
        ];
        projectTargets.forEach((project) => {
            if (!matches(project.title, project.path.join(" / "), "项目概览", "项目目标", "当前重点", "阶段总结", "最终总结")) return;
            matchingCommands.push({
                id: `project-${project.id}`,
                group: translate("workspaces.diary.projects"),
                title: project.title,
                description: project.path.join(" / "),
                run: () => searchActions.onOpenProject(project.id),
            });
        });
    }

    workspaceState.reviewCards.forEach((reviewCard) => {
        if (!matches(reviewCard.title, reviewCard.statusLabel, reviewCard.dateOrRange)) return;
        matchingCommands.push({
            id: `review-${reviewCard.period}`,
            group: translate("workspaces.diary.review"),
            title: reviewCard.title,
            description: `${reviewCard.statusLabel} · ${reviewCard.dateOrRange}`,
            run: () => (reviewCard.docId ? searchActions.onOpenDoc(reviewCard.docId) : searchActions.onGoReview()),
        });
    });

    workspaceState.notifications.forEach((notification) => {
        if (!matches(notification.title, notification.description, notification.type, notification.level)) return;
        matchingCommands.push({
            id: `notification-${notification.id}`,
            group: translate("workspaces.diary.notifications"),
            title: notification.title,
            description: notification.description,
            run: () => searchActions.onOpenNotification(notification.id),
        });
    });

    const shownCommandIds = new Set<string>();
    return matchingCommands.filter((command) => {
        if (shownCommandIds.has(command.id)) return false;
        shownCommandIds.add(command.id);
        return true;
    }).slice(0, 18);
}
