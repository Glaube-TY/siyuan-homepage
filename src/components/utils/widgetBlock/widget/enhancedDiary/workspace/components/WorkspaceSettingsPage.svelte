<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy } from "svelte";
    import { showMessage } from "siyuan";
    import { lsNotebooks } from "@/api";
    import { validateProjectParentDoc } from "../../enhancedDiaryProjectContainer";
    import {
        DEFAULT_ENHANCED_DIARY_CONFIG,
        ENHANCED_DIARY_PERIODS,
        type EnhancedDiaryConfig,
        type EnhancedDiaryMonthRule,
        type EnhancedDiaryPeriod,
        type EnhancedDiaryYearRule,
        type EnhancedDiaryWeekday,
        type EnhancedDiaryDayWorkspaceSectionFieldKey,
    } from "../../enhancedDiaryTypes";
    import {
        getEnhancedDiaryHeadingPlan,
        parseMarkdownHeadingTree,
        matchesRootHeading,
        normalizeHeadingTitle,
        type EnhancedDiaryHeadingNode,
    } from "../../enhancedDiaryMarkdownSections";
    import {
        getFieldAliases,
        getPrimaryFieldTitle,
        getReviewFieldLookupAliases,
        getWorkspaceReviewFieldEntries,
        headingTitleMatchesAliases,
        isCarryoverField,
        isEnhancedDiaryTaskManagementEnabled,
        isTaskReviewField,
        parseAliasInput,
    } from "../../enhancedDiaryTemplateFieldMapping";
    import WorkspaceIcon from "./WorkspaceIcon.svelte";
    import EnhancedDiaryNotifySettingsPanel from "@/features/enhanced-diary-notify/components/EnhancedDiaryNotifySettingsPanel.svelte";
    import { writeTextToClipboard } from "@/libs/clipboard";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        config: EnhancedDiaryConfig;
        saving?: boolean;
        onSave: (config: EnhancedDiaryConfig) => boolean | Promise<boolean>;
        onOpenAndAppendTemplate: () => void | Promise<void>;
    }

    type SettingsTab = "basic" | "project" | "tasks" | "calendar" | "record" | "review" | "templates" | "fieldMapping" | "notifications";
    type TemplateHealthStatus = "ok" | "missing" | "suggest";

    interface TemplateHealthCheck {
        key: string;
        label: string;
        description: string;
        status: TemplateHealthStatus;
    }

    let {
        config,
        saving = false,
        onSave,
        onOpenAndAppendTemplate,
    }: Props = $props();

    const WEEKDAY_OPTIONS: { value: EnhancedDiaryWeekday; label: string }[] = [
        { value: 0, label: workspaceMessage("workspaces.diary.sunday") },
        { value: 1, label: workspaceMessage("workspaces.diary.monday") },
        { value: 2, label: workspaceMessage("workspaces.diary.tuesday") },
        { value: 3, label: workspaceMessage("workspaces.diary.wednesday") },
        { value: 4, label: workspaceMessage("workspaces.diary.thursday") },
        { value: 5, label: workspaceMessage("workspaces.diary.friday") },
        { value: 6, label: workspaceMessage("workspaces.diary.saturday") },
    ];

    const MONTH_RULE_OPTIONS: { value: EnhancedDiaryMonthRule; label: string }[] = [
        { value: "monthEnd", label: workspaceMessage("workspaces.diary.lastDayOfTheMonth") },
        { value: "nextMonthFirst", label: workspaceMessage("workspaces.diary.firstDayOfTheNextMonth") },
    ];

    const YEAR_RULE_OPTIONS: { value: EnhancedDiaryYearRule; label: string }[] = [
        { value: "dec31", label: workspaceMessage("workspaces.diary.december31") },
        { value: "nextJan1", label: workspaceMessage("workspaces.diary.january1NextYear") },
    ];

    const PERIOD_LABELS: Record<EnhancedDiaryPeriod, string> = {
        day: workspaceMessage("workspaces.diary.diary"),
        week: workspaceMessage("workspaces.diary.weeklyDiary"),
        month: workspaceMessage("workspaces.diary.monthlyDiary"),
        year: workspaceMessage("workspaces.diary.annualDiary"),
    };

    const VARIABLE_HINTS = workspaceMessage("workspaces.diary.availableVariablesDateWeekMonthYearTheWorkspaceMaintainsTheCompletionMarkerInTheRootHeading");

    let activeSettingsTab: SettingsTab = $state("basic");
    let componentAlive = true;
    onDestroy(() => { componentAlive = false; });
    let activeTemplatePeriod: EnhancedDiaryPeriod = $state("day");
    let notebooks = $state<{ id: string; name: string }[]>([]);
    let notebooksLoading = $state(true);
    let notebooksLoadFailed = $state(false);
    let parentDocInput = $state("");
    let parentDocInfo = $state<{
        id: string;
        title: string;
        notebookId: string;
        path: string;
        hpath: string;
    } | null>(null);
    let parentDocLoading = $state(false);
    let parentDocError = $state("");
    let projectValidationError = $state("");
    let parentDocValidateVersion = $state(0);

    function cloneConfig(value: EnhancedDiaryConfig): EnhancedDiaryConfig {
        return {
            ...value,
            templates: { ...value.templates },
            projectStorage: { ...value.projectStorage },
            workspaceSettings: {
                calendar: { ...value.workspaceSettings.calendar },
                modules: { ...value.workspaceSettings.modules },
                tasks: { ...value.workspaceSettings.tasks },
            },
            recordCategorySuggestions: [...value.recordCategorySuggestions],
            reviewReminderWindows: {
                week: { ...value.reviewReminderWindows.week },
                month: { ...value.reviewReminderWindows.month },
                year: { ...value.reviewReminderWindows.year },
            },
            headingStructure: { ...value.headingStructure },
            templateFieldMapping: {
                rootHeadings: { ...value.templateFieldMapping.rootHeadings },
                dayWorkspaceSections: { ...value.templateFieldMapping.dayWorkspaceSections },
                reviewSections: {
                    day: {
                        ...value.templateFieldMapping.reviewSections.day,
                        fields: [...value.templateFieldMapping.reviewSections.day.fields],
                        carryoverField: [...value.templateFieldMapping.reviewSections.day.carryoverField],
                    },
                    week: {
                        ...value.templateFieldMapping.reviewSections.week,
                        fields: [...value.templateFieldMapping.reviewSections.week.fields],
                        carryoverField: [...value.templateFieldMapping.reviewSections.week.carryoverField],
                    },
                    month: {
                        ...value.templateFieldMapping.reviewSections.month,
                        fields: [...value.templateFieldMapping.reviewSections.month.fields],
                        carryoverField: [...value.templateFieldMapping.reviewSections.month.carryoverField],
                    },
                    year: {
                        ...value.templateFieldMapping.reviewSections.year,
                        fields: [...value.templateFieldMapping.reviewSections.year.fields],
                        carryoverField: [...value.templateFieldMapping.reviewSections.year.carryoverField],
                    },
                },
            },
        };
    }

    let draft = $state<EnhancedDiaryConfig>(cloneConfig(DEFAULT_ENHANCED_DIARY_CONFIG));
    let lastConfigSignature = $state("");
    let recordCategorySuggestionsText = $state(
        DEFAULT_ENHANCED_DIARY_CONFIG.recordCategorySuggestions.join("\n")
    );
    const hasUnsavedChanges = $derived(
        JSON.stringify(draft) !== lastConfigSignature ||
        recordCategorySuggestionsText !== draft.recordCategorySuggestions.join("\n")
    );

    function syncRecordCategorySuggestionsText(): void {
        recordCategorySuggestionsText = draft.recordCategorySuggestions.join("\n");
    }

    function applyRecordCategorySuggestionsText(): void {
        draft.recordCategorySuggestions = Array.from(
            new Set(
                recordCategorySuggestionsText
                    .split("\n")
                    .map((line) => line.trim().replace(/\n/g, ""))
                    .filter((line) => line.length > 0 && line.length <= 30),
            ),
        );
    }

    function hasText(template: string, text: string): boolean {
        return template.includes(text);
    }

    function findChildByAliases(
        parent: EnhancedDiaryHeadingNode | null,
        aliases: string[]
    ): EnhancedDiaryHeadingNode | null {
        if (!parent) return null;
        const preferredLevel = parent.level + 1;
        for (const child of parent.children) {
            if (child.level === preferredLevel && headingTitleMatchesAliases(normalizeHeadingTitle(child.title), aliases)) {
                return child;
            }
        }
        for (const child of parent.children) {
            if (child.level > preferredLevel && headingTitleMatchesAliases(normalizeHeadingTitle(child.title), aliases)) {
                return child;
            }
        }
        for (const child of parent.children) {
            const result = findChildByAliases(child, aliases);
            if (result) return result;
        }
        return null;
    }

    /**
     * Check if a template markdown contains a section at the given alias path.
     * Uses heading tree parsing for text-based matching.
     */
    function templateHasSection(template: string, aliasesPath: string[][], period: EnhancedDiaryPeriod): boolean {
        const roots = parseMarkdownHeadingTree(template);
        const periodRoot = roots.find((node) => node.level === 1 && matchesRootHeading(normalizeHeadingTitle(node.title), period, draft.templateFieldMapping));
        if (!periodRoot) return false;
        let current: EnhancedDiaryHeadingNode | null = periodRoot;
        for (const aliases of aliasesPath) {
            current = findChildByAliases(current, aliases);
            if (!current) return false;
        }
        return true;
    }

    /**
     * Check if template has a root heading matching the period (level 1, with alias support).
     */
    function templateHasRootHeading(template: string, period: EnhancedDiaryPeriod): boolean {
        const roots = parseMarkdownHeadingTree(template);
        for (const node of roots) {
            if (node.level === 1 && matchesRootHeading(normalizeHeadingTitle(node.title), period, draft.templateFieldMapping)) {
                return true;
            }
        }
        return false;
    }

    function makeCheck(
        key: string,
        label: string,
        description: string,
        ok: boolean,
        statusWhenMissing: TemplateHealthStatus = "missing"
    ): TemplateHealthCheck {
        return {
            key,
            label,
            description,
            status: ok ? "ok" : statusWhenMissing,
        };
    }

    const taskManagementEnabled = $derived(isEnhancedDiaryTaskManagementEnabled(draft));

    const templateHealthChecks = $derived.by((): TemplateHealthCheck[] => {
        const template = draft.templates[activeTemplatePeriod] || "";
        const hs = draft.headingStructure;
        const plan = getEnhancedDiaryHeadingPlan(hs, activeTemplatePeriod);
        const baseHash = "#".repeat(plan.baseLevel);
        const subHash = "#".repeat(plan.subLevel);
        const m = draft.templateFieldMapping;

        const checks: TemplateHealthCheck[] = [];

        if (activeTemplatePeriod === "day") {
            checks.push(
                makeCheck("day-root", workspaceMessage("workspaces.diary.diaryRootHeading"), workspaceMessage("workspaces.diary.locatesTheDiaryRootSuggestedHeadingThe", { value1: String(getPrimaryFieldTitle(m, "rootHeadings", "day")) }), templateHasRootHeading(template, "day"))
            );
            if (taskManagementEnabled) {
                checks.push(
                    makeCheck("task-mgmt", workspaceMessage("workspaces.diary.taskManagementSection"), workspaceMessage("workspaces.diary.parentSectionForTaskListsSuggestedHeading", { value1: String(baseHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "taskManagement")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "taskManagement")], activeTemplatePeriod)),
                    makeCheck("new-tasks", workspaceMessage("workspaces.diary.newTaskSection"), workspaceMessage("workspaces.diary.newTasksGoHereSuggestedHeadingMatching", { value1: String(subHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "newTasks")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "taskManagement"), getFieldAliases(m, "dayWorkspaceSections", "newTasks")], activeTemplatePeriod)),
                    makeCheck("migrated-tasks", workspaceMessage("workspaces.diary.carriedOverTasksSection"), workspaceMessage("workspaces.diary.tasksCarriedForwardGoHereSuggestedHeading", { value1: String(subHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "migratedTasks")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "taskManagement"), getFieldAliases(m, "dayWorkspaceSections", "migratedTasks")], activeTemplatePeriod)),
                    makeCheck("task-log", workspaceMessage("workspaces.diary.taskActivitySection"), workspaceMessage("workspaces.diary.taskCreationRolloverAndDeletionLogsGo", { value1: String(subHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "taskLog")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "taskManagement"), getFieldAliases(m, "dayWorkspaceSections", "taskLog")], activeTemplatePeriod), "suggest"),
                makeCheck("project-progress", workspaceMessage("workspaces.diary.legacyProjectProgressSection"), workspaceMessage("workspaces.diary.keepsOlderDiarySectionsReadableProjectSources"), true, "suggest")
                );
            }
            checks.push(
                makeCheck("quick-records", workspaceMessage("workspaces.diary.quickEntriesSection"), workspaceMessage("workspaces.diary.quickEntriesGoHereByCategorySuggested", { value1: String(baseHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "quickRecords")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "quickRecords")], activeTemplatePeriod)),
                makeCheck("daily-review", workspaceMessage("workspaces.diary.dailyReviewSection"), workspaceMessage("workspaces.diary.currentAndPastDailyReviewsUseThis", { value1: String(baseHash), value2: String(getPrimaryFieldTitle(m, "dayWorkspaceSections", "dailyReview")) }), templateHasSection(template, [getFieldAliases(m, "dayWorkspaceSections", "dailyReview")], activeTemplatePeriod))
            );
        } else {
            const period = activeTemplatePeriod;
            const periodLabel = PERIOD_LABELS[period];
            const variableKey = period === "week" ? "{{week}}" : period === "month" ? "{{month}}" : "{{year}}";
            const variableLabel = period === "week" ? workspaceMessage("workspaces.diary.weekVariable") : period === "month" ? workspaceMessage("workspaces.diary.monthVariable") : workspaceMessage("workspaces.diary.yearVariable");
            checks.push(
                makeCheck(`${period}-title`, workspaceMessage("workspaces.diary.heading", { value1: String(periodLabel) }), workspaceMessage("workspaces.diary.locatesTheRootSuggestedHeading", { value1: String(periodLabel), value2: String(getPrimaryFieldTitle(m, "rootHeadings", period)) }), templateHasRootHeading(template, period)),
                makeCheck(`${period}-variable`, variableLabel, workspaceMessage("workspaces.diary.showsTheCurrent", { value1: String(period === "week" ? workspaceMessage("workspaces.diary.weekNumber") : period === "month" ? workspaceMessage("workspaces.diary.month") : workspaceMessage("workspaces.diary.year")) }), hasText(template, variableKey), "suggest"),
                makeCheck(`${period}-range`, workspaceMessage("workspaces.diary.periodRangeVariable"), workspaceMessage("workspaces.diary.showTheStartAndEndOf", { value1: String(period === "week" ? workspaceMessage("workspaces.diary.thisWeek2") : period === "month" ? workspaceMessage("workspaces.diary.thisMonth") : workspaceMessage("workspaces.diary.thisYear2")) }), hasText(template, "{{周期范围}}"), "suggest"),
                makeCheck(`${period}-review`, workspaceMessage("workspaces.diary.reviewSection", { value1: String(periodLabel) }), workspaceMessage("workspaces.diary.storesTheReviewSuggestedHeadingMatchingUses", { value1: String(periodLabel), value2: String(baseHash), value3: String(getPrimaryFieldTitle(m, "reviewSections", period, "reviewRoot")) }), templateHasSection(template, [getFieldAliases(m, "reviewSections", period, "reviewRoot")], period))
            );
            const reviewFieldEntries = getWorkspaceReviewFieldEntries(m, period, taskManagementEnabled);
            for (let i = 0; i < reviewFieldEntries.length; i++) {
                const { label: fieldTitle, originalIndex } = reviewFieldEntries[i];
                const fieldLookupAliases = getReviewFieldLookupAliases(m, period, fieldTitle, originalIndex);
                checks.push(
                    makeCheck(
                        `${period}-field-${i}`,
                        workspaceMessage("workspaces.diary.section", { value1: String(fieldTitle) }),
                        workspaceMessage("workspaces.diary.suggestedHeadingMatchingUsesHeadingText", { value1: String(subHash), value2: String(fieldTitle) }),
                        templateHasSection(template, [getFieldAliases(m, "reviewSections", period, "reviewRoot"), fieldLookupAliases], period)
                    )
                );
            }
        }

        return checks;
    });

    const templateMissingCount = $derived(templateHealthChecks.filter((item) => item.status === "missing").length);
    const templateSuggestCount = $derived(templateHealthChecks.filter((item) => item.status === "suggest").length);
    const templateHealthScore = $derived(
        templateHealthChecks.length === 0
            ? 100
            : Math.round((templateHealthChecks.filter((item) => item.status === "ok").length / templateHealthChecks.length) * 100)
    );

    $effect(() => {
        const signature = JSON.stringify(config);
        if (signature === lastConfigSignature) return;
        lastConfigSignature = signature;
        draft = cloneConfig(config);
        syncRecordCategorySuggestionsText();
        parentDocInput = config.projectStorage.parentDocId;
        parentDocInfo = null;
        parentDocError = "";
        if (config.projectStorage.mode === "parentDoc" && config.projectStorage.parentDocId) {
            void validateParentDocId(config.projectStorage.parentDocId);
        }
    });

    onMount(() => {
        lsNotebooks()
            .then((res) => {
                notebooks = (res?.notebooks || []).map((nb: any) => ({
                    id: nb.id,
                    name: nb.name,
                }));
            })
            .catch((err) => {
                console.warn("[WorkspaceSettingsPage] load notebooks failed", err);
                notebooksLoadFailed = true;
            })
            .finally(() => {
                notebooksLoading = false;
            });
    });

    function getNotebookName(notebookId: string): string {
        if (notebooksLoading) return workspaceMessage("workspaces.diary.identifyingNotebook");
        const nb = notebooks.find((item) => item.id === notebookId);
        return nb?.name || workspaceMessage("workspaces.diary.couldNotReadNotebookName");
    }

    async function validateParentDocId(id: string): Promise<void> {
        const trimmed = id.trim();
        if (!trimmed) {
            parentDocInfo = null;
            parentDocError = "";
            return;
        }
        const version = parentDocValidateVersion + 1;
        parentDocValidateVersion = version;
        parentDocLoading = true;
        parentDocError = "";
        projectValidationError = "";
        try {
            const result = await validateProjectParentDoc(trimmed);
            if (version !== parentDocValidateVersion) return;
            if (!result.valid || !result.info) {
                parentDocInfo = null;
                parentDocError = result.error || workspaceMessage("workspaces.diary.thisIdDoesNotIdentifyAParentDocument");
                return;
            }
            const info = result.info;
            parentDocInfo = {
                id: info.id,
                title: info.title,
                notebookId: info.notebookId,
                path: info.path,
                hpath: info.hpath,
            };
            if (parentDocInput.trim() === info.id) {
                draft.projectStorage = {
                    ...draft.projectStorage,
                    parentDocId: info.id,
                    notebookId: info.notebookId,
                };
            }
        } catch (reason) {
            if (version !== parentDocValidateVersion) return;
            parentDocInfo = null;
            parentDocError = reason instanceof Error ? reason.message : workspaceMessage("workspaces.diary.couldNotVerifyTheParentDocumentCheckTheIdAndTryAgain");
        } finally {
            if (version === parentDocValidateVersion) {
                parentDocLoading = false;
            }
        }
    }

    function handleParentDocInputChange(): void {
        parentDocInfo = null;
        parentDocError = "";
        projectValidationError = "";
        parentDocValidateVersion += 1;
    }

    async function saveSettings(): Promise<void> {
        projectValidationError = "";
        if (draft.projectStorage.mode === "notebook") {
            if (!draft.projectStorage.notebookId) {
                projectValidationError = workspaceMessage("workspaces.diary.selectAProjectNotebook");
                showMessage(projectValidationError, 3500);
                return;
            }
        } else if (draft.projectStorage.mode === "parentDoc") {
            const trimmed = parentDocInput.trim();
            if (!trimmed || !parentDocInfo || parentDocInfo.id !== trimmed) {
                projectValidationError = workspaceMessage("workspaces.diary.verifyAndSelectAValidParentDocumentFirst");
                showMessage(projectValidationError, 3500);
                return;
            }
        }
        applyRecordCategorySuggestionsText();
        normalizeReviewFieldsBeforeSave();
        if (await onSave(draft) && componentAlive) lastConfigSignature = JSON.stringify(draft);
    }

    function discardSettings(): void {
        draft = cloneConfig(config);
        lastConfigSignature = JSON.stringify(config);
        syncRecordCategorySuggestionsText();
        parentDocInput = config.projectStorage.parentDocId;
        parentDocInfo = null;
        parentDocError = "";
        projectValidationError = "";
        parentDocValidateVersion += 1;
        if (config.projectStorage.mode === "parentDoc" && config.projectStorage.parentDocId) {
            void validateParentDocId(config.projectStorage.parentDocId);
        }
    }

    function restoreTemplate(period: EnhancedDiaryPeriod): void {
        draft.templates[period] = DEFAULT_ENHANCED_DIARY_CONFIG.templates[period];
    }

    const ROOT_HEADING_LABELS: Record<EnhancedDiaryPeriod, string> = {
        day: "今日日记",
        week: "周复盘",
        month: "月复盘",
        year: "年复盘",
    };

    const DAY_WORKSPACE_SECTION_LABELS: Record<EnhancedDiaryDayWorkspaceSectionFieldKey, string> = {
        overview: "今日概览",
        taskManagement: "任务管理",
        newTasks: "新建任务",
        migratedTasks: "迁移任务",
        taskLog: "任务动态",
        quickRecords: "快速记录",
        dailyReview: "今日复盘",
        projectProgress: "旧项目推进（兼容）",
    };

    const DEFAULT_CARRYOVER_FIELD_LABELS: Record<EnhancedDiaryPeriod, string> = {
        day: "明日关注",
        week: "下周计划",
        month: "下月计划",
        year: "明年方向",
    };

    function getFieldMappingText(
        group: "rootHeadings",
        key: EnhancedDiaryPeriod
    ): string;
    function getFieldMappingText(
        group: "dayWorkspaceSections",
        key: EnhancedDiaryDayWorkspaceSectionFieldKey
    ): string;
    function getFieldMappingText(
        group: "reviewSections",
        period: EnhancedDiaryPeriod,
        key: "reviewRoot" | "fields" | "carryoverField",
        fieldIndex?: number
    ): string;
    function getFieldMappingText(
        group: "rootHeadings" | "dayWorkspaceSections" | "reviewSections",
        keyOrPeriod: EnhancedDiaryPeriod | EnhancedDiaryDayWorkspaceSectionFieldKey,
        key?: "reviewRoot" | "fields" | "carryoverField",
        fieldIndex?: number
    ): string {
        if (group === "rootHeadings") {
            return (draft.templateFieldMapping.rootHeadings[keyOrPeriod as EnhancedDiaryPeriod] || []).join("\n");
        }
        if (group === "dayWorkspaceSections") {
            return (draft.templateFieldMapping.dayWorkspaceSections[keyOrPeriod as EnhancedDiaryDayWorkspaceSectionFieldKey] || []).join("\n");
        }
        const period = keyOrPeriod as EnhancedDiaryPeriod;
        const section = draft.templateFieldMapping.reviewSections[period];
        if (!section) return "";
        if (key === "reviewRoot") return section.reviewRoot.join("\n");
        if (key === "carryoverField") return section.carryoverField.join("\n");
        if (typeof fieldIndex === "number") return section.fields[fieldIndex] || "";
        return section.fields.join("\n");
    }

    function setFieldMappingText(
        group: "rootHeadings",
        key: EnhancedDiaryPeriod,
        value: string
    ): void;
    function setFieldMappingText(
        group: "dayWorkspaceSections",
        key: EnhancedDiaryDayWorkspaceSectionFieldKey,
        value: string
    ): void;
    function setFieldMappingText(
        group: "reviewSections",
        period: EnhancedDiaryPeriod,
        value: string,
        key: "reviewRoot" | "fields" | "carryoverField",
        fieldIndex?: number
    ): void;
    function setFieldMappingText(
        group: "rootHeadings" | "dayWorkspaceSections" | "reviewSections",
        keyOrPeriod: EnhancedDiaryPeriod | EnhancedDiaryDayWorkspaceSectionFieldKey,
        value: string,
        key?: "reviewRoot" | "fields" | "carryoverField",
        fieldIndex?: number
    ): void {
        const parsed = parseAliasInput(value);
        if (group === "rootHeadings") {
            draft.templateFieldMapping.rootHeadings[keyOrPeriod as EnhancedDiaryPeriod] = parsed;
            return;
        }
        if (group === "dayWorkspaceSections") {
            draft.templateFieldMapping.dayWorkspaceSections[keyOrPeriod as EnhancedDiaryDayWorkspaceSectionFieldKey] = parsed;
            return;
        }
        const period = keyOrPeriod as EnhancedDiaryPeriod;
        const section = draft.templateFieldMapping.reviewSections[period];
        if (key === "reviewRoot") {
            section.reviewRoot = parsed;
        } else if (key === "carryoverField") {
            section.carryoverField = parsed.length > 0 ? parsed : [DEFAULT_CARRYOVER_FIELD_LABELS[period]];
        } else if (typeof fieldIndex === "number") {
            const oldTitle = section.fields[fieldIndex];
            const newTitle = parsed[0] || "";
            section.fields[fieldIndex] = newTitle;
            // 如果用户修改的是当前承接字段，同步更新 carryoverField 别名，避免改名后失去承接关系
            if (oldTitle && newTitle && isCarryoverField(draft.templateFieldMapping, period, oldTitle)) {
                const normalizedOld = normalizeHeadingTitle(oldTitle);
                const existing = section.carryoverField.filter((a) => normalizeHeadingTitle(a) !== normalizedOld);
                section.carryoverField = [newTitle, ...existing];
            }
        } else {
            section.fields = parsed;
        }
    }

    function addReviewField(period: EnhancedDiaryPeriod): void {
        const section = draft.templateFieldMapping.reviewSections[period];
        const newIndex = section.fields.length + 1;
        section.fields.push(`字段 ${newIndex}`);
    }

    function removeReviewField(period: EnhancedDiaryPeriod, index: number): void {
        const section = draft.templateFieldMapping.reviewSections[period];
        const fieldTitle = section.fields[index];
        // 再次保护承接字段，防止误删导致计划承接断裂
        if (fieldTitle && isCarryoverField(draft.templateFieldMapping, period, fieldTitle)) {
            return;
        }
        section.fields = section.fields.filter((_, i) => i !== index);
    }

    function isCarryoverFieldForPeriod(period: EnhancedDiaryPeriod, fieldTitle: string): boolean {
        return isCarryoverField(draft.templateFieldMapping, period, fieldTitle);
    }

    function normalizeReviewFieldsBeforeSave(): void {
        for (const period of ENHANCED_DIARY_PERIODS) {
            const section = draft.templateFieldMapping.reviewSections[period];
            section.fields = Array.from(
                new Set(
                    section.fields
                        .map((f) => f.trim().replace(/\s+/g, " "))
                        .filter((f) => f.length > 0 && f.length <= 50)
                )
            );
            // 确保每个周期至少有一个承接字段存在；若用户误删，将 carryoverField 第一项追加回来
            const hasCarryover = section.fields.some((f) => isCarryoverField(draft.templateFieldMapping, period, f));
            if (!hasCarryover && section.carryoverField.length > 0) {
                const fallback = section.carryoverField[0].trim().replace(/\s+/g, " ");
                if (fallback && !section.fields.includes(fallback)) {
                    section.fields.push(fallback);
                }
            }
        }
    }

    function restoreDefaultFieldMapping(): void {
        draft.templateFieldMapping = cloneConfig(DEFAULT_ENHANCED_DIARY_CONFIG).templateFieldMapping;
    }

    function buildReviewFieldsTemplate(period: EnhancedDiaryPeriod, baseHash: string, subHash: string): string {
        const m = draft.templateFieldMapping;
        const reviewRoot = getPrimaryFieldTitle(m, "reviewSections", period, "reviewRoot");
        const reviewFields = m.reviewSections[period].fields.filter(
            (field) => taskManagementEnabled || !isTaskReviewField(period, field)
        );
        const fieldLines = reviewFields.map((field) => `${subHash} ${field}`).join("\n\n");
        return `${baseHash} ${reviewRoot}\n\n${fieldLines}`;
    }

    function buildPlanAwareTemplate(period: EnhancedDiaryPeriod): string {
        const hs = draft.headingStructure;
        const plan = getEnhancedDiaryHeadingPlan(hs, period, draft.templateFieldMapping);
        const baseHash = "#".repeat(plan.baseLevel);
        const subHash = "#".repeat(plan.subLevel);
        const m = draft.templateFieldMapping;

        if (period === "day") {
            const root = getPrimaryFieldTitle(m, "rootHeadings", "day");
            const quickRecords = getPrimaryFieldTitle(m, "dayWorkspaceSections", "quickRecords");
            const taskLines = taskManagementEnabled
                ? [
                    `${baseHash} ${getPrimaryFieldTitle(m, "dayWorkspaceSections", "taskManagement")}`,
                    `${subHash} ${getPrimaryFieldTitle(m, "dayWorkspaceSections", "newTasks")}`,
                    `${subHash} ${getPrimaryFieldTitle(m, "dayWorkspaceSections", "migratedTasks")}`,
                    `${subHash} ${getPrimaryFieldTitle(m, "dayWorkspaceSections", "taskLog")}`,
                ].join("\n\n")
                : "";
            const reviewLines = buildReviewFieldsTemplate("day", baseHash, subHash);
            const body = [taskLines, `${baseHash} ${quickRecords}`, reviewLines].filter(Boolean).join("\n\n");
            return `# ${root}\n\n${body}`;
        }

        const root = getPrimaryFieldTitle(m, "rootHeadings", period);
        const reviewLines = buildReviewFieldsTemplate(period, baseHash, subHash);
        return `# ${root}\n\n周期：{{周期范围}}\n\n${reviewLines}`;
    }

    async function copyRecommendedTemplateSnippet(): Promise<void> {
        const current = draft.templates[activeTemplatePeriod] || "";
        const missingChecks = templateHealthChecks.filter((item) => item.status !== "ok");
        const recommendedTemplate = buildPlanAwareTemplate(activeTemplatePeriod);
        const content = [
            `<!-- ${PERIOD_LABELS[activeTemplatePeriod]} 推荐模板片段，仅供手动参考 -->`,
            missingChecks.length > 0
                ? `<!-- 当前缺失/建议检查项：${missingChecks.map((item) => item.label).join("、")} -->`
                : "<!-- 当前模板检查已通过，下面是基于当前配置的推荐模板。 -->",
            "",
            recommendedTemplate || current,
        ].join("\n");

        try {
            await writeTextToClipboard(content);
            showMessage(workspaceMessage("workspaces.diary.suggestedTemplateCopied"), 2500);
        } catch (err) {
            console.warn("[WorkspaceSettingsPage] copy template snippet failed", err);
            showMessage(workspaceMessage("workspaces.diary.couldNotCopyCopyTheDefaultTemplate"), 3000);
        }
    }
</script>

<section class="settings-page">
    <div class="settings-head">
        <div>
            <h2 class="wk-page-title">{workspaceMessage("mobile.action.settings.label")}</h2>
            <p class="wk-page-description">{workspaceMessage("workspaces.diary.setWorkspaceContentCalendarAndEntryPreferences")}</p>
            <p>{workspaceMessage("workspaces.diary.editTemplatesAndWorkspacePreferencesHereWidget")}</p>
        </div>
    </div>

    <div class="settings-tabs" aria-label={workspaceMessage("workspaces.diary.workspaceSettingsCategories")}>
        <button type="button" class:active={activeSettingsTab === "basic"} onclick={() => (activeSettingsTab = "basic")}>{workspaceMessage("workspaces.diary.basics")}</button>
        <button type="button" class:active={activeSettingsTab === "project"} onclick={() => (activeSettingsTab = "project")}>{workspaceMessage("widget.time.project")}</button>
        <button type="button" class:active={activeSettingsTab === "tasks"} onclick={() => (activeSettingsTab = "tasks")}>{workspaceMessage("widget.time.task")}</button>
        <button type="button" class:active={activeSettingsTab === "calendar"} onclick={() => (activeSettingsTab = "calendar")}>{workspaceMessage("workspaces.diary.calendar")}</button>
        <button type="button" class:active={activeSettingsTab === "record"} onclick={() => (activeSettingsTab = "record")}>{workspaceMessage("workspaces.diary.entries")}</button>
        <button type="button" class:active={activeSettingsTab === "review"} onclick={() => (activeSettingsTab = "review")}>{workspaceMessage("workspaces.diary.review")}</button>
        <button type="button" class:active={activeSettingsTab === "templates"} onclick={() => (activeSettingsTab = "templates")}>{workspaceMessage("workspaces.diary.templates")}</button>
        <button type="button" class:active={activeSettingsTab === "fieldMapping"} onclick={() => (activeSettingsTab = "fieldMapping")}>{workspaceMessage("workspaces.diary.fieldMatching")}</button>
        <button type="button" class:active={activeSettingsTab === "notifications"} onclick={() => (activeSettingsTab = "notifications")}>{workspaceMessage("workspaces.diary.notifications")}</button>
    </div>

    {#if activeSettingsTab === "basic"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="diary" size={18} />
                <span>{workspaceMessage("workspaces.diary.diariesAndReviews")}</span>
            </div>

            <div class="input-row preference-row important-preference">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.diaryNotebook")}</strong>
                    <small>{workspaceMessage("workspaces.diary.usedToFindAndCreateDailyDiaries")}</small>
                </span>
                <select bind:value={draft.dailyNotebookId}>
                    <option value="">{workspaceMessage("workspaces.diary.selectDiaryNotebook")}</option>
                    {#each notebooks as nb}
                        <option value={nb.id}>{nb.name}</option>
                    {/each}
                </select>
            </div>
            {#if notebooksLoadFailed}
                <div class="inline-error">{workspaceMessage("workspaces.diary.couldNotLoadNotebooksRefreshTheWorkspace")}</div>
            {/if}

            <div class="input-row preference-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.weeklyReviewDate")}</strong>
                    <small>{workspaceMessage("workspaces.diary.targetDayForTheWeeklyReview")}</small>
                </span>
                <div class="preference-segmented" aria-label={workspaceMessage("workspaces.diary.weeklyReviewDate")}>
                    {#each WEEKDAY_OPTIONS as opt}
                        <button type="button" class:active={draft.weekReviewDay === opt.value} onclick={() => (draft.weekReviewDay = opt.value)}>{opt.label}</button>
                    {/each}
                </div>
            </div>

            <div class="input-row preference-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.monthlyReviewRule")}</strong>
                    <small>{workspaceMessage("workspaces.diary.targetDateForTheMonthlyReview")}</small>
                </span>
                <div class="preference-segmented" aria-label={workspaceMessage("workspaces.diary.monthlyReviewRule")}>
                    {#each MONTH_RULE_OPTIONS as opt}
                        <button type="button" class:active={draft.monthReviewRule === opt.value} onclick={() => (draft.monthReviewRule = opt.value)}>{opt.value === "monthEnd" ? workspaceMessage("workspaces.diary.endOfMonth") : workspaceMessage("workspaces.diary.firstDayOfNextMonth")}</button>
                    {/each}
                </div>
            </div>

            <div class="input-row preference-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.annualReviewRule")}</strong>
                    <small>{workspaceMessage("workspaces.diary.targetDateForTheAnnualReview")}</small>
                </span>
                <div class="preference-segmented" aria-label={workspaceMessage("workspaces.diary.annualReviewRule")}>
                    {#each YEAR_RULE_OPTIONS as opt}
                        <button type="button" class:active={draft.yearReviewRule === opt.value} onclick={() => (draft.yearReviewRule = opt.value)}>{opt.value === "dec31" ? workspaceMessage("workspaces.diary.endOfYear") : workspaceMessage("workspaces.diary.firstDayOfNextYear")}</button>
                    {/each}
                </div>
            </div>

        </section>

        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="tasks" size={18} />
                <span>{workspaceMessage("workspaces.diary.workspaceModules")}</span>
            </div>
            <p class="setting-desc">{workspaceMessage("workspaces.diary.disablingTasksAndProjectsStopsWorkspaceReads")}</p>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.enableTaskManagement")}</strong>
                    <small>{workspaceMessage("workspaces.diary.hidesTaskAndProjectNavigationStatisticsCommands")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.modules.taskManagementEnabled} />
            </label>
        </section>

        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="template" size={18} />
                <span>{workspaceMessage("workspaces.diary.headingStructure")}</span>
            </div>
            <p class="setting-desc">{workspaceMessage("workspaces.diary.theStartLevelAffectsSuggestedTemplatesAnd")}</p>

            <label class="input-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.workspaceHeadingStartLevel")}</strong>
                    <small>{workspaceMessage("workspaces.diary.headingLevelForSectionsSuchAsTasks")}</small>
                </span>
                <select bind:value={draft.headingStructure.dayWorkspaceBaseHeadingLevel}>
                    <option value={2}>{workspaceMessage("workspaces.diary.h2Default")}</option>
                    <option value={3}>H3</option>
                    <option value={4}>H4</option>
                </select>
            </label>
        </section>
    {:else if activeSettingsTab === "project"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="projects" size={18} />
                <span>{workspaceMessage("workspaces.diary.projectLocation")}</span>
            </div>
            <p class="setting-desc">{workspaceMessage("workspaces.diary.directChildDocumentsAreRootProjectsUse")}</p>

            <div class="input-row preference-row">
                <span><strong>{workspaceMessage("workspaces.diary.locationType")}</strong><small>{workspaceMessage("workspaces.diary.notebookRootOrParentDocument")}</small></span>
                <div class="preference-segmented" aria-label={workspaceMessage("workspaces.diary.projectLocationType")}>
                    <button type="button" class:active={draft.projectStorage.mode === "notebook"} onclick={() => (draft.projectStorage.mode = "notebook")}>{workspaceMessage("widget.viz.notebook")}</button>
                    <button type="button" class:active={draft.projectStorage.mode === "parentDoc"} onclick={() => (draft.projectStorage.mode = "parentDoc")}>{workspaceMessage("workspaces.diary.parentDocument")}</button>
                </div>
            </div>

            {#if draft.projectStorage.mode === "notebook"}
                <label class="input-row preference-row">
                    <span><strong>{workspaceMessage("workspaces.diary.projectNotebook")}</strong><small>{workspaceMessage("workspaces.diary.rootProjectsMustBeInThisNotebook")}</small></span>
                    <select bind:value={draft.projectStorage.notebookId}>
                        <option value="">{workspaceMessage("workspaces.diary.selectProjectNotebook")}</option>
                        {#each notebooks as nb}<option value={nb.id}>{nb.name}</option>{/each}
                    </select>
                </label>
            {:else}
                <div class="project-parent-section">
                    <label class="input-row preference-row project-parent-input-row">
                        <span>
                            <strong>{workspaceMessage("workspaces.diary.parentDocumentId")}</strong>
                            <small>{workspaceMessage("workspaces.diary.pasteAndVerifyASiyuanDocumentId")}</small>
                        </span>
                        <div class="parent-doc-input-wrap">
                            <input
                                type="text"
                                bind:value={parentDocInput}
                                oninput={handleParentDocInputChange}
                                placeholder={workspaceMessage("workspaces.diary.eG20240101123456Abcdefg")}
                            />
                            <button
                                type="button"
                                class="wk-btn wk-btn-secondary"
                                onclick={() => void validateParentDocId(parentDocInput)}
                                disabled={parentDocLoading || !parentDocInput.trim()}
                            >
                                {parentDocLoading ? workspaceMessage("workspaces.diary.verifying") : workspaceMessage("workspaces.diary.verify")}
                            </button>
                        </div>
                    </label>

                    {#if parentDocInfo}
                        <div class="parent-doc-info">
                            <div class="parent-doc-info-head">
                                <strong>{parentDocInfo.title}</strong>
                            </div>
                            <div class="parent-doc-info-item">{workspaceMessage("workspaces.diary.notebook")}{getNotebookName(parentDocInfo.notebookId)}</div>
                            <div class="parent-doc-info-item">{workspaceMessage("workspaces.diary.path")}{parentDocInfo.hpath || parentDocInfo.path}</div>
                        </div>
                    {:else if parentDocError}
                        <div class="parent-doc-error">{parentDocError}</div>
                    {/if}
                </div>
            {/if}
            {#if projectValidationError}
                <div class="inline-error">{projectValidationError}</div>
            {/if}
        </section>
    {:else if activeSettingsTab === "tasks"}
        <section class="setting-card" class:disabled-group={!taskManagementEnabled}>
            <div class="setting-card-title"><WorkspaceIcon name="tasks" size={18} /><span>{workspaceMessage("workspaces.diary.taskCenterDefaults")}</span></div>
            {#if !taskManagementEnabled}<p class="setting-desc">{workspaceMessage("workspaces.diary.taskManagementIsOffThesePreferencesApply")}</p>{/if}
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.defaultTaskView")}</strong><small>{workspaceMessage("workspaces.diary.firstViewWhenOpeningTaskCenter")}</small></span><select disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.defaultView}><option value="list">{workspaceMessage("widget.docs.list")}</option><option value="kanban">{workspaceMessage("workspaces.diary.board")}</option><option value="agenda">{workspaceMessage("workspaces.diary.timeline")}</option><option value="calendar">{workspaceMessage("workspaces.diary.calendar")}</option><option value="timeline">{workspaceMessage("workspaces.countdown.timeline")}</option><option value="gantt">{workspaceMessage("workspaces.diary.gantt")}</option><option value="matrix">{workspaceMessage("workspaces.diary.matrix")}</option><option value="analytics">{workspaceMessage("workspaces.money.analysis")}</option></select></label>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.defaultCompletionFilter")}</strong><small>{workspaceMessage("workspaces.diary.usePendingTasksToKeepCompletedTasks")}</small></span><select disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.defaultCompletionScope}><option value="active">{workspaceMessage("widget.tasks.toDo")}</option><option value="completed">{workspaceMessage("workspaces.diary.done")}</option><option value="all">{workspaceMessage("mobile.all")}</option></select></label>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.defaultSortOrder")}</strong><small>{workspaceMessage("workspaces.diary.smartSortPrioritizesDateIssuesOverdueItems")}</small></span><select disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.defaultSort}><option value="smart">{workspaceMessage("workspaces.diary.smartSort")}</option><option value="deadline">{workspaceMessage("workspaces.diary.earliestDue")}</option><option value="start">{workspaceMessage("workspaces.diary.earliestStart")}</option><option value="priority">{workspaceMessage("workspaces.diary.highestPriority")}</option><option value="risk">{workspaceMessage("workspaces.diary.highestRisk")}</option><option value="source">{workspaceMessage("workspaces.diary.mostRecentSource")}</option><option value="name">{workspaceMessage("workspaces.diary.nameAZ")}</option></select></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.diary.showCompletedTasksInCalendar")}</strong><small>{workspaceMessage("workspaces.diary.showOnlyPendingTasksWhenDisabled")}</small></span><input class="b3-switch fn__flex-center" type="checkbox" disabled={!taskManagementEnabled} bind:checked={draft.workspaceSettings.tasks.showCompletedInCalendar} /></label>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.firstDayOfWeek")}</strong><small>{workspaceMessage("workspaces.diary.usedForTimelinesWeekCalendarsAndWeek")}</small></span><select disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.weekStartDay}><option value={1}>{workspaceMessage("workspaces.diary.monday")}</option><option value={0}>{workspaceMessage("workspaces.diary.sunday")}</option></select></label>
        </section>
        <section class="setting-card" class:disabled-group={!taskManagementEnabled}>
            <div class="setting-card-title"><WorkspaceIcon name="filter" size={18} /><span>{workspaceMessage("workspaces.diary.riskAndPriorityMatrix")}</span></div>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.importanceThreshold")}</strong><small>{workspaceMessage("workspaces.diary.thisPriorityAndHigherCountAsImportant")}</small></span><select disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.matrixImportanceThreshold}><option value={2}>{workspaceMessage("workspaces.diary.mediumOrHigher")}</option><option value={3}>{workspaceMessage("workspaces.diary.highOrHigher")}</option><option value={4}>{workspaceMessage("workspaces.diary.urgentOnly")}</option></select></label>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.daysUntilUrgent")}</strong><small>{workspaceMessage("workspaces.diary.aTaskBecomesUrgentWhenItsDue")}</small></span><input type="number" min="1" max="30" step="1" disabled={!taskManagementEnabled} bind:value={draft.workspaceSettings.tasks.matrixUrgencyDays} /></label>
            <label class="input-row"><span><strong>{workspaceMessage("workspaces.diary.daysBeforeRolloverReminder")}</strong><small>{workspaceMessage("workspaces.diary.remindAboutOlderPendingTasksWithNo")}</small></span><input type="number" min="1" max="3650" step="1" disabled={!taskManagementEnabled} bind:value={draft.taskMigrationReminderDays} /></label>
        </section>
    {:else if activeSettingsTab === "calendar"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="calendar" size={18} />
                <span>{workspaceMessage("workspaces.diary.calendarAppearance")}</span>
            </div>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("widget.media.lunarDate")}</strong>
                    <small>{workspaceMessage("workspaces.diary.showLunarDayNamesInCalendarCells")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.calendar.showLunar} />
            </label>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("widget.media.solarTerm")}</strong>
                    <small>{workspaceMessage("workspaces.diary.showSolarTermNamesInCalendarCells")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.calendar.showSolarTerm} />
            </label>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.traditionalAndGregorianHolidays")}</strong>
                    <small>{workspaceMessage("workspaces.diary.showFestivalAndHolidayNamesInCalendar")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.calendar.showFestival} />
            </label>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.publicHolidays")}</strong>
                    <small>{workspaceMessage("workspaces.diary.preferPublicHolidayNamesInCalendarCells")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.calendar.showLegalHoliday} />
            </label>
            <label class="switch-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.compactCounts")}</strong>
                    <small>{workspaceMessage("workspaces.diary.showCountsLikeDiary2Tasks1")}</small>
                </span>
                <input class="b3-switch fn__flex-center" type="checkbox" bind:checked={draft.workspaceSettings.calendar.showBriefCounts} />
            </label>
        </section>
    {:else if activeSettingsTab === "record"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="records" size={18} />
                <span>{workspaceMessage("workspaces.diary.suggestedQuickEntryCategories")}</span>
            </div>
            <p class="setting-desc">{workspaceMessage("workspaces.diary.enterOneOptionPerLineActualCategories")}</p>
            <textarea
                class="b3-text-field"
                bind:value={recordCategorySuggestionsText}
                onchange={applyRecordCategorySuggestionsText}
                rows={6}
                placeholder={workspaceMessage("workspaces.diary.oneCategoryPerLine")}
            ></textarea>
        </section>
    {:else if activeSettingsTab === "review"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="review" size={18} />
                <span>{workspaceMessage("workspaces.diary.reviewReminderWindow")}</span>
            </div>
            <p class="setting-desc">{workspaceMessage("workspaces.diary.weeklyMonthlyAndAnnualReviewRemindersUse")}</p>

            <label class="input-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.weeklyReview")}</strong>
                    <small>{workspaceMessage("workspaces.diary.daysBeforeAndAfterTheDueDate")}</small>
                </span>
                <div class="window-inputs">
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.week.beforeDays}
                        placeholder={workspaceMessage("workspaces.diary.beforeDue")}
                    />
                    <span class="window-separator">/</span>
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.week.afterDays}
                        placeholder={workspaceMessage("workspaces.diary.afterDue")}
                    />
                </div>
            </label>

            <label class="input-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.monthlySummary")}</strong>
                    <small>{workspaceMessage("workspaces.diary.daysBeforeAndAfterTheDueDate")}</small>
                </span>
                <div class="window-inputs">
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.month.beforeDays}
                        placeholder={workspaceMessage("workspaces.diary.beforeDue")}
                    />
                    <span class="window-separator">/</span>
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.month.afterDays}
                        placeholder={workspaceMessage("workspaces.diary.afterDue")}
                    />
                </div>
            </label>

            <label class="input-row">
                <span>
                    <strong>{workspaceMessage("workspaces.diary.annualSummary")}</strong>
                    <small>{workspaceMessage("workspaces.diary.daysBeforeAndAfterTheDueDate")}</small>
                </span>
                <div class="window-inputs">
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.year.beforeDays}
                        placeholder={workspaceMessage("workspaces.diary.beforeDue")}
                    />
                    <span class="window-separator">/</span>
                    <input
                        type="number"
                        min="0"
                        max="30"
                        step="1"
                        bind:value={draft.reviewReminderWindows.year.afterDays}
                        placeholder={workspaceMessage("workspaces.diary.afterDue")}
                    />
                </div>
            </label>
        </section>
    {:else if activeSettingsTab === "templates"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="template" size={18} />
                <span>{workspaceMessage("workspaces.diary.templateSettings")}</span>
            </div>

            <div class="template-tabs" aria-label={workspaceMessage("workspaces.diary.templateType")}>
                {#each ENHANCED_DIARY_PERIODS as period}
                    <button
                        type="button"
                        class:active={activeTemplatePeriod === period}
                        onclick={() => (activeTemplatePeriod = period)}
                    >
                        {PERIOD_LABELS[period]}
                    </button>
                {/each}
            </div>

            <div class="template-toolbar">
                <span>{VARIABLE_HINTS}</span>
                <div class="template-toolbar-actions">
                    <button type="button" onclick={copyRecommendedTemplateSnippet}>{workspaceMessage("workspaces.diary.copySuggestedSection")}</button>
                    <button type="button" onclick={() => restoreTemplate(activeTemplatePeriod)}>{workspaceMessage("workspaces.diary.restoreDefaultTemplate")}</button>
                </div>
            </div>

            <div class="template-health-card">
                <div class="template-health-summary">
                    <div>
                        <strong>{workspaceMessage("workspaces.diary.templateHealthCheck")}</strong>
                        <span>{workspaceMessage("workspaces.diary.checkTheTemplateWithoutChangingIt")}</span>
                    </div>
                    <div class="health-score">
                        <strong>{templateHealthScore}</strong>
                        <span>{workspaceMessage("widget.time.min")}</span>
                    </div>
                </div>
                <div class="template-health-stats">
                    <span class:bad={templateMissingCount > 0}>{workspaceMessage("workspaces.diary.missing")} {templateMissingCount}</span>
                    <span class:warn={templateSuggestCount > 0}>{workspaceMessage("workspaces.diary.recommended")} {templateSuggestCount}</span>
                    <span>{workspaceMessage("workspaces.diary.check")} {templateHealthChecks.length}</span>
                </div>
                <div class="template-health-list">
                    {#each templateHealthChecks as item}
                        <div class="template-health-item status-{item.status}">
                            <span class="health-dot"></span>
                            <div>
                                <strong>{item.label}</strong>
                                <small>{item.description}</small>
                            </div>
                            <em>{item.status === "ok" ? workspaceMessage("workspaces.diary.ok") : item.status === "missing" ? workspaceMessage("workspaces.diary.missing") : workspaceMessage("workspaces.diary.suggestedSettings")}</em>
                        </div>
                    {/each}
                </div>
            </div>

            <textarea
                bind:value={draft.templates[activeTemplatePeriod]}
                class="template-textarea"
                rows={18}
                placeholder={workspaceMessage("workspaces.diary.enterMarkdownTemplateFor", { value1: String(PERIOD_LABELS[activeTemplatePeriod]) })}
            ></textarea>
        </section>

        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="open" size={18} />
                <span>{workspaceMessage("workspaces.diary.templateMaintenance")}</span>
            </div>
            <div class="template-actions">
                <button type="button" class="wk-btn wk-btn-primary" onclick={onOpenAndAppendTemplate}>{workspaceMessage("workspaces.diary.openAndFillInTemplate")}</button>
            </div>
            <p class="card-note">{workspaceMessage("workspaces.diary.fillingInATemplateAddsMissingHeadings")}</p>
        </section>
    {:else if activeSettingsTab === "notifications"}
        <EnhancedDiaryNotifySettingsPanel />
    {:else if activeSettingsTab === "fieldMapping"}
        <section class="setting-card">
            <div class="setting-card-title">
                <WorkspaceIcon name="diary" size={18} />
                <span>{workspaceMessage("workspaces.diary.fieldMatching")}</span>
            </div>
            <p class="card-note">{workspaceMessage("workspaces.diary.customHeadingsApplyToMatchingSuggestedTemplates")}</p>

            <div class="field-mapping-actions">
                <button type="button" class="settings-action-btn secondary" onclick={restoreDefaultFieldMapping}>{workspaceMessage("workspaces.diary.restoreDefaultFieldMappings")}</button>
            </div>

            <div class="field-mapping-group">
                <h3>{workspaceMessage("workspaces.diary.rootHeadingMatching")}</h3>
                <p class="field-mapping-hint">{workspaceMessage("workspaces.diary.theFirstNameAddsHeadingsToNew")}</p>
                <div class="field-mapping-grid">
                    {#each ENHANCED_DIARY_PERIODS as period}
                        <label class="field-mapping-item">
                            <span>{ROOT_HEADING_LABELS[period]}</span>
                            <textarea
                                rows="3"
                                value={getFieldMappingText("rootHeadings", period)}
                                oninput={(e) => setFieldMappingText("rootHeadings", period, e.currentTarget.value)}
                                placeholder={workspaceMessage("workspaces.diary.eG", { value1: String(ROOT_HEADING_LABELS[period]) })}
                            ></textarea>
                        </label>
                    {/each}
                </div>
            </div>

            <div class="field-mapping-group">
                <h3>{workspaceMessage("workspaces.diary.diaryAndEntrySections")}</h3>
                <p class="field-mapping-hint">{workspaceMessage("workspaces.diary.separateAliasesWithLineBreaksOrCommas")}</p>
                <div class="field-mapping-grid field-mapping-grid-2">
                    {#each (["quickRecords", "dailyReview"] as EnhancedDiaryDayWorkspaceSectionFieldKey[]) as sectionKey}
                        <label class="field-mapping-item">
                            <span>{DAY_WORKSPACE_SECTION_LABELS[sectionKey]}</span>
                            <textarea
                                rows="3"
                                value={getFieldMappingText("dayWorkspaceSections", sectionKey)}
                                oninput={(e) => setFieldMappingText("dayWorkspaceSections", sectionKey, e.currentTarget.value)}
                                placeholder={workspaceMessage("workspaces.diary.eG", { value1: String(DAY_WORKSPACE_SECTION_LABELS[sectionKey]) })}
                            ></textarea>
                        </label>
                    {/each}
                </div>
            </div>

            <div class="field-mapping-group" class:disabled-group={!taskManagementEnabled}>
                <div class="field-mapping-group-head">
                    <h3>{workspaceMessage("workspaces.diary.taskSections")}</h3>
                    {#if !taskManagementEnabled}
                        <span class="module-disabled-badge">{workspaceMessage("workspaces.diary.taskManagementIsDisabled")}</span>
                    {/if}
                </div>
                <p class="field-mapping-hint">{workspaceMessage("workspaces.diary.turningOffTaskManagementKeepsTheAliases")}</p>
                <div class="field-mapping-grid field-mapping-grid-2">
                    {#each (["taskManagement", "newTasks", "migratedTasks", "taskLog"] as EnhancedDiaryDayWorkspaceSectionFieldKey[]) as sectionKey}
                        <label class="field-mapping-item">
                            <span>{DAY_WORKSPACE_SECTION_LABELS[sectionKey]}</span>
                            <textarea
                                rows="3"
                                value={getFieldMappingText("dayWorkspaceSections", sectionKey)}
                                oninput={(e) => setFieldMappingText("dayWorkspaceSections", sectionKey, e.currentTarget.value)}
                                placeholder={workspaceMessage("workspaces.diary.eG", { value1: String(DAY_WORKSPACE_SECTION_LABELS[sectionKey]) })}
                                disabled={!taskManagementEnabled}
                            ></textarea>
                        </label>
                    {/each}
                </div>
            </div>

            <div class="field-mapping-group" class:disabled-group={!taskManagementEnabled}>
                <div class="field-mapping-group-head">
                    <h3>{workspaceMessage("workspaces.diary.projectSections")}</h3>
                    {#if !taskManagementEnabled}
                        <span class="module-disabled-badge">{workspaceMessage("workspaces.diary.taskManagementIsDisabled")}</span>
                    {/if}
                </div>
                <p class="field-mapping-hint">{workspaceMessage("workspaces.diary.theLegacyProjectProgressSectionRemainsReadable")}</p>
                <div class="field-mapping-grid field-mapping-grid-2">
                    {#each (["projectProgress"] as EnhancedDiaryDayWorkspaceSectionFieldKey[]) as sectionKey}
                        <label class="field-mapping-item">
                            <span>{DAY_WORKSPACE_SECTION_LABELS[sectionKey]}</span>
                            <textarea
                                rows="3"
                                value={getFieldMappingText("dayWorkspaceSections", sectionKey)}
                                oninput={(e) => setFieldMappingText("dayWorkspaceSections", sectionKey, e.currentTarget.value)}
                                placeholder={workspaceMessage("workspaces.diary.eG", { value1: String(DAY_WORKSPACE_SECTION_LABELS[sectionKey]) })}
                                disabled={!taskManagementEnabled}
                            ></textarea>
                        </label>
                    {/each}
                </div>
            </div>

            <div class="field-mapping-group">
                <h3>{workspaceMessage("workspaces.diary.reviewFields")}</h3>
                <p class="field-mapping-hint">{workspaceMessage("workspaces.diary.eachPeriodHasItsOwnFieldsRoot")}{taskManagementEnabled ? "" : workspaceMessage("workspaces.diary.taskManagementIsOffTaskReviewFields")}{workspaceMessage("workspaces.diary.renamingAFieldKeepsItsOldHeading")}</p>
                {#each ENHANCED_DIARY_PERIODS as period}
                    {@const carryoverLabel = DEFAULT_CARRYOVER_FIELD_LABELS[period]}
                    <div class="field-mapping-subgroup">
                        <h4>{ROOT_HEADING_LABELS[period]} / {PERIOD_LABELS[period]}</h4>
                        <div class="field-mapping-grid field-mapping-grid-2">
                            <label class="field-mapping-item">
                                <span>{workspaceMessage("workspaces.diary.reviewRootHeading")}</span>
                                <textarea
                                    rows="2"
                                    value={getFieldMappingText("reviewSections", period, "reviewRoot")}
                                    oninput={(e) => setFieldMappingText("reviewSections", period, e.currentTarget.value, "reviewRoot")}
                                    placeholder={workspaceMessage("workspaces.diary.reviewSectionHeading")}
                                ></textarea>
                            </label>
                            {#each draft.templateFieldMapping.reviewSections[period].fields as fieldTitle, index}
                                {@const isCarryover = isCarryoverFieldForPeriod(period, fieldTitle)}
                                <label class="field-mapping-item">
                                    <span class="field-mapping-field-label">
                                        {isCarryover ? workspaceMessage("workspaces.diary.fieldFollowUp", { value1: String(index + 1) }) : workspaceMessage("workspaces.diary.field", { value1: String(index + 1) })}
                                        {#if isCarryover}
                                            <small class="carryover-hint">{carryoverLabel}{workspaceMessage("workspaces.diary.usedTo")}{period === "day" ? workspaceMessage("workspaces.review.tomorrow") : period === "week" ? workspaceMessage("workspaces.diary.nextWeek") : period === "month" ? workspaceMessage("workspaces.diary.nextMonth2") : workspaceMessage("workspaces.diary.nextYear")}{workspaceMessage("workspaces.diary.showPreviousPeriodSPlan")}</small>
                                        {/if}
                                    </span>
                                    <div class="field-mapping-field-row">
                                        <input
                                            type="text"
                                            value={getFieldMappingText("reviewSections", period, "fields", index)}
                                            oninput={(e) => setFieldMappingText("reviewSections", period, e.currentTarget.value, "fields", index)}
                                            placeholder={workspaceMessage("workspaces.diary.field", { value1: String(index + 1) })}
                                        />
                                        <button
                                            type="button"
                                            class="settings-action-btn danger"
                                            title={isCarryover ? workspaceMessage("workspaces.diary.theDefaultFollowUpFieldIsProtected") : workspaceMessage("workspaces.diary.deleteField")}
                                            disabled={isCarryover}
                                            onclick={() => removeReviewField(period, index)}
                                        >{workspaceMessage("common.delete")}</button>
                                    </div>
                                </label>
                            {/each}
                            <label class="field-mapping-item">
                                <span>{workspaceMessage("workspaces.diary.followUpFieldAliases")}</span>
                                <textarea
                                    rows="2"
                                    value={getFieldMappingText("reviewSections", period, "carryoverField")}
                                    oninput={(e) => setFieldMappingText("reviewSections", period, e.currentTarget.value, "carryoverField")}
                                    placeholder={workspaceMessage("workspaces.diary.eG", { value1: String(carryoverLabel) })}
                                ></textarea>
                            </label>
                        </div>
                        <div class="field-mapping-subgroup-actions">
                            <button type="button" class="settings-action-btn secondary" onclick={() => addReviewField(period)}>{workspaceMessage("workspaces.diary.addField")}</button>
                        </div>
                    </div>
                {/each}
            </div>
        </section>
    {/if}
    {#if hasUnsavedChanges}
        <div class="settings-save-bar">
            <span>{workspaceMessage("workspaces.diary.unsavedChanges")}</span>
            <div>
                <button type="button" class="wk-btn wk-btn-secondary" disabled={saving} onclick={discardSettings}>{workspaceMessage("workspaces.diary.discard")}</button>
                <button type="button" class="wk-btn wk-btn-primary" disabled={saving} onclick={saveSettings}>
                    {saving ? workspaceMessage("workspaces.review.saving") : workspaceMessage("workspaces.diary.saveSettings")}
                </button>
            </div>
        </div>
    {/if}
</section>

<style>
    .preference-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 20px;
    }

    .important-preference {
        margin-bottom: 4px;
        padding-inline: 14px !important;
        border: 1px solid var(--wk-border-subtle);
        border-radius: var(--wk-radius-md);
        background: var(--b3-theme-background);
    }

    .preference-segmented {
        display: flex;
        flex-wrap: wrap;
        gap: 3px;
        padding: 3px;
        border-radius: var(--wk-radius-sm);
        background: var(--b3-theme-background);
    }

    .preference-segmented button {
        min-height: 32px;
        padding: 5px 10px;
        border: 0;
        border-radius: calc(var(--wk-radius-sm) - 2px);
        background: transparent;
        color: var(--wk-ink-muted);
        cursor: pointer;
    }

    .preference-segmented button.active {
        background: color-mix(in srgb, var(--b3-theme-primary) 9%, transparent);
        color: var(--b3-theme-primary);
    }

    @container (max-width: 620px) {
        .preference-row { grid-template-columns: 1fr; gap: 10px; }
    }
    .settings-save-bar {
        position: sticky;
        z-index: 30;
        bottom: 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-top: 22px;
        padding: 12px 14px 12px 18px;
        border: 1px solid var(--wk-primary-border);
        border-radius: 16px;
        background: color-mix(in srgb, var(--wk-bg-card) 88%, transparent);
        box-shadow: var(--wk-shadow-popover);
        backdrop-filter: blur(20px) saturate(1.2);
        color: var(--wk-ink-secondary);
        font-size: 13px;
    }

    .settings-save-bar > div { display: flex; gap: 8px; }
    .settings-page {
        display: flex;
        flex-direction: column;
        gap: var(--wk-gap-md);
    }

    .settings-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--wk-gap-sm);
    }

    .settings-head h2 {
        margin: 0;
        font-size: var(--wk-text-lg);
        font-weight: 700;
        color: var(--wk-ink);
    }

    .settings-head p,
    .card-note {
        margin: 4px 0 0;
        font-size: var(--wk-text-sm);
        line-height: 1.5;
        color: var(--wk-ink-muted);
    }

    .setting-desc {
        margin: 2px 0 12px;
        font-size: var(--wk-text-sm);
        line-height: 1.6;
        color: var(--wk-ink-muted);
    }

    .setting-card textarea.b3-text-field {
        display: block;
        width: 100%;
        min-height: 132px;
        box-sizing: border-box;
        margin-top: 10px;
        padding: 10px 12px;
        line-height: 1.55;
        resize: vertical;
    }

    .settings-tabs,
    .template-tabs {
        display: inline-flex;
        width: fit-content;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        overflow: hidden;
        background: var(--wk-surface);
    }

    .settings-tabs button,
    .template-tabs button {
        min-width: 72px;
        border: none;
        border-right: 1px solid var(--wk-border);
        background: var(--wk-background);
        color: var(--wk-ink-secondary);
        padding: 7px 13px;
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: background var(--wk-transition-fast), color var(--wk-transition-fast);
    }

    .settings-tabs button:last-child,
    .template-tabs button:last-child {
        border-right: none;
    }

    .settings-tabs button.active,
    .template-tabs button.active {
        background: var(--wk-primary);
        color: var(--wk-primary-contrast);
    }

    .setting-card {
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-md);
        background: var(--wk-surface);
        padding: var(--wk-gap-md);
    }

    .setting-card-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 10px;
        color: var(--wk-ink);
        font-size: var(--wk-text-md);
        font-weight: 700;
    }

    .switch-row,
    .input-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--wk-gap-sm);
        padding: 10px 0;
        border-top: 1px solid var(--wk-border);
    }

    .switch-row span,
    .input-row span {
        min-width: 0;
    }

    .switch-row strong,
    .input-row strong {
        display: block;
        color: var(--wk-ink-secondary);
        font-size: var(--wk-text-base);
        font-weight: 600;
    }

    .switch-row small,
    .input-row small,
    .template-toolbar {
        display: block;
        margin-top: 3px;
        color: var(--wk-ink-faint);
        font-size: var(--wk-text-xs);
        line-height: 1.45;
    }

    .input-row input[type="number"],
    .input-row select {
        width: 160px;
        height: 32px;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 0 8px;
        font-size: var(--wk-text-base);
    }

    .window-inputs {
        display: flex;
        align-items: center;
        gap: var(--wk-gap-xs);
    }

    .window-inputs input[type="number"] {
        width: 72px;
    }

    .window-separator {
        color: var(--wk-ink-faint);
        font-size: var(--wk-text-base);
    }

    .template-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--wk-gap-sm);
        margin: 12px 0 8px;
        opacity: 1;
    }

    .template-toolbar span {
        min-width: 0;
        color: var(--wk-ink-muted);
    }

    .template-toolbar-actions {
        display: inline-flex;
        align-items: center;
        gap: var(--wk-gap-xs);
        flex-shrink: 0;
    }

    .template-health-card {
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-md);
        background: var(--wk-background);
        padding: 12px;
        margin-bottom: 10px;
    }

    .template-health-summary {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--wk-gap-sm);
        margin-bottom: 8px;
    }

    .template-health-summary strong {
        display: block;
        font-size: var(--wk-text-base);
        color: var(--wk-ink-secondary);
    }

    .template-health-summary span {
        display: block;
        margin-top: 2px;
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-muted);
    }

    .health-score {
        min-width: 56px;
        text-align: right;
    }

    .health-score strong {
        font-size: var(--wk-text-xl);
        line-height: 1;
        color: var(--wk-primary);
        font-variant-numeric: tabular-nums;
    }

    .template-health-stats {
        display: flex;
        flex-wrap: wrap;
        gap: var(--wk-gap-xs);
        margin-bottom: 10px;
    }

    .template-health-stats span {
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-pill);
        padding: 2px 8px;
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-secondary);
        background: var(--wk-surface);
    }

    .template-health-stats span.bad {
        color: var(--wk-error);
        border-color: var(--wk-error-border);
        background: var(--wk-error-bg);
    }

    .template-health-stats span.warn {
        color: var(--wk-warning);
        border-color: var(--wk-warning-border);
        background: var(--wk-warning-bg);
    }

    .template-health-list {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 8px;
    }

    .template-health-item {
        min-width: 0;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-surface);
        padding: 9px 10px;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 8px;
    }

    .health-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--wk-success);
    }

    .template-health-item.status-missing .health-dot {
        background: var(--wk-error);
    }

    .template-health-item.status-suggest .health-dot {
        background: var(--wk-warning);
    }

    .template-health-item strong {
        display: block;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .template-health-item small {
        display: block;
        margin-top: 2px;
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .template-health-item em {
        font-style: normal;
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-muted);
        white-space: nowrap;
    }

    .template-textarea {
        width: 100%;
        min-height: 320px;
        box-sizing: border-box;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 10px 12px;
        font-family: var(--b3-font-family-code, monospace);
        font-size: var(--wk-text-sm);
        line-height: 1.55;
        resize: vertical;
    }

    .template-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--wk-gap-xs);
        border-top: 1px solid var(--wk-border);
        padding-top: 12px;
    }

    .template-actions button,
    .settings-tabs button,
    .template-tabs button,
    .template-toolbar-actions button {
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 7px 12px;
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: border-color var(--wk-transition-fast), color var(--wk-transition-fast);
    }

    .template-actions button:hover:not(:disabled),
    .settings-tabs button:hover:not(:disabled),
    .template-tabs button:hover:not(:disabled),
    .template-toolbar-actions button:hover:not(:disabled) {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .template-actions button:disabled,
    .settings-tabs button:disabled,
    .template-tabs button:disabled,
    .template-toolbar-actions button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
    }

    .inline-error {
        border-top: 1px solid var(--wk-border);
        padding: 8px 0 2px;
        color: var(--wk-error);
        font-size: var(--wk-text-sm);
    }

    @container (max-width: 720px) {
        .settings-head,
        .switch-row,
        .input-row,
        .template-toolbar {
            flex-direction: column;
            align-items: stretch;
        }

        .settings-tabs,
        .template-tabs,
        .input-row input[type="number"],
        .input-row select {
            width: 100%;
        }

        .template-toolbar-actions {
            width: 100%;
            flex-direction: column;
            align-items: stretch;
        }

        .settings-tabs button,
        .template-tabs button {
            flex: 1;
            min-width: 0;
        }
    }

    .field-mapping-group {
        margin-top: var(--wk-gap-md);
    }

    .field-mapping-group h3 {
        margin: 0 0 6px;
        font-size: var(--wk-text-base);
        color: var(--wk-ink);
    }

    .field-mapping-subgroup {
        margin-top: 12px;
        padding: 12px;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
    }

    .field-mapping-subgroup h4 {
        margin: 0 0 10px;
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-secondary);
    }

    .field-mapping-hint {
        margin: 0 0 10px;
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-muted);
        line-height: 1.45;
    }

    .field-mapping-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 12px;
    }

    .field-mapping-grid-2 {
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    }

    .field-mapping-item {
        display: flex;
        flex-direction: column;
        gap: var(--wk-gap-xs);
    }

    .field-mapping-item span {
        font-size: var(--wk-text-sm);
        color: var(--wk-ink-secondary);
        font-weight: 600;
    }

    .field-mapping-item textarea,
    .field-mapping-item input[type="text"] {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
        color: var(--wk-ink);
        padding: 8px 10px;
        font-size: var(--wk-text-base);
        resize: vertical;
    }

    .field-mapping-group-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--wk-gap-sm);
        margin-bottom: 6px;
    }

    .field-mapping-group-head h3 {
        margin: 0;
    }

    .module-disabled-badge {
        font-size: var(--wk-text-xs);
        color: var(--wk-ink-muted);
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-pill);
        padding: 2px 8px;
        white-space: nowrap;
    }

    .disabled-group textarea {
        opacity: 0.55;
        cursor: not-allowed;
        background: var(--wk-background);
    }

    .field-mapping-field-label {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .carryover-hint {
        font-weight: 400;
        font-size: var(--wk-text-xs);
        opacity: 0.7;
    }

    .field-mapping-field-row {
        display: flex;
        gap: var(--wk-gap-xs);
        align-items: center;
    }

    .field-mapping-field-row input[type="text"] {
        flex: 1;
    }

    .field-mapping-actions,
    .field-mapping-subgroup-actions {
        display: flex;
        gap: var(--wk-gap-xs);
        margin: 10px 0 14px;
    }

    .field-mapping-subgroup-actions {
        margin: 10px 0 0;
    }

    .settings-action-btn {
        flex-shrink: 0;
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-sm);
        background: var(--wk-background);
        color: var(--wk-ink-secondary);
        padding: 6px 12px;
        font-size: var(--wk-text-sm);
        cursor: pointer;
        transition: border-color var(--wk-transition-fast), color var(--wk-transition-fast);
    }

    .settings-action-btn:hover:not(:disabled) {
        border-color: var(--wk-primary);
        color: var(--wk-primary);
    }

    .settings-action-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .settings-action-btn.danger:hover:not(:disabled) {
        border-color: var(--wk-error);
        color: var(--wk-error);
    }

    .field-mapping-item input[type="text"] {
        height: 34px;
    }

    .project-parent-section {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .project-parent-input-row .parent-doc-input-wrap {
        display: flex;
        gap: 8px;
        align-items: center;
        flex: 1;
        min-width: 0;
    }

    .project-parent-input-row input[type="text"] {
        flex: 1;
        min-width: 0;
        height: 34px;
    }

    .parent-doc-info {
        border: 1px solid var(--wk-border);
        border-radius: var(--wk-radius-md);
        background: var(--wk-background);
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .parent-doc-info-head {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
    }

    .parent-doc-info-head strong {
        color: var(--wk-ink-secondary);
        font-size: var(--wk-text-base);
    }

    .parent-doc-info-item {
        color: var(--wk-ink-muted);
        font-size: var(--wk-text-sm);
        word-break: break-all;
    }

    .parent-doc-error {
        border: 1px solid var(--wk-error-border);
        border-radius: var(--wk-radius-md);
        background: var(--wk-error-bg);
        color: var(--wk-error);
        padding: 10px 14px;
        font-size: var(--wk-text-sm);
    }

    @container (max-width: 620px) {
        .project-parent-input-row .parent-doc-input-wrap {
            flex-direction: column;
            align-items: stretch;
        }
    }
</style>
