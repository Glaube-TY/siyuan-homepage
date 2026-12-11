<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy } from "svelte";
    import * as echarts from "@/utils/charts/echarts";
    import {
        getLatestDailyNotesWithStatus,
        getDailyNoteDate,
        type DailyNoteInfo,
        type DailyNoteCalendarEntry,
    } from "./latestDailyNotes";
    import { openDocs } from "@/components/tools/openDocs";
    import {
        createFloatingDocPopup,
        createFloatingDocPopupWithPosition,
        setMouseOnTrigger,
        hideImmediately,
    } from "@/components/tools/floatingDoc";
    import { resolveBuiltinDocIcon, resolveConfiguredDocIcon, type DocIconResult } from "@/components/tools/docIcon";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { formatLocalDate } from "@/components/tools/date-utils";
    const { t: widgetMessage, date: localizedDate } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const isMobilePlacement = $derived(placement === "mobile");

    const parsed = $derived(JSON.parse(contentTypeJson));
    const limit = $derived(parsed.data?.limit || 5);
    const recentJournalsShowType = $derived(
        parsed.data?.recentJournalsShowType || "list"
    );
    const recentJournalsCalendarIcon = $derived(
        parsed.data?.recentJournalsCalendarIcon || "📝"
    );
    const recentJournalsCalendarIconSize = $derived(
        parsed.data?.recentJournalsCalendarIconSize || 16
    );
    const showLatestDailyNotesFloatDoc = $derived(
        parsed.data?.showLatestDailyNotesFloatDoc ?? true
    );
    const latestDailyNotesFloatDocShowTime = $derived(
        parsed.data?.latestDailyNotesFloatDocShowTime || 0.1
    );
    const useBuiltinDocIcon = $derived(parsed.data?.useBuiltinDocIcon ?? false);

    // 获取文档图标（优先内置图标，否则回退到默认图标）
    function getDocIcon(doc: DailyNoteCalendarEntry): DocIconResult {
        if (useBuiltinDocIcon) {
            const builtin = resolveBuiltinDocIcon(doc);
            if (builtin) return builtin;
        }
        return resolveConfiguredDocIcon(recentJournalsCalendarIcon, "📝");
    }

    // 原始数据
    let calendarDates: Record<string, DailyNoteCalendarEntry> = {};
    let dailyNotesModeLabel = $state(widgetMessage("widget.docs.approximateResults"));
    let dailyNotesReadFailed = $state(false);
    let dailyNotesLimited = $state(false);
    let dailyNotesStatusMessage = $state(widgetMessage("widget.docs.noDailyNoteFolderIsConfiguredAndThe"));

    // 最终显示的笔记
    let displayedDocs: DailyNoteInfo[] = $state([]);

    let currentDate: Date = $state(new Date());
    
    // 悬浮窗定时器（列表模式）
    let listFloatDocTimeout: number | null = $state(null);
    // 悬浮窗定时器（日历模式）
    let calendarFloatDocTimeout: number | null = null;
    // mouseleave 延迟定时器
    let listMouseLeaveTimeout: number | null = null;
    let calendarMouseLeaveTimeout: number | null = null;
    // 图表初始化定时器
    let chartInitTimeout: number | null = null;
    // 延后重绘 timeout id
    let redrawTimeoutId: number | null = null;
    // ECharts 实例引用
    let chartInstance: echarts.ECharts | null = null;
    // 图表容器本地引用
    let chartContainer: HTMLDivElement | null = $state(null);
    // 主题观察器
    let themeObserver: MutationObserver | null = null;
    // 主题调度 timeout id
    let themeScheduleTimeout: number | null = null;
    // 上次主题签名
    let lastThemeSignature: string = "";
    // ResizeObserver
    let resizeObserver: ResizeObserver | null = null;
    // resize 调度 raf id
    let resizeRafId: number | null = null;
    // 组件销毁标记
    let isDestroyed = false;
    // 标记鼠标是否在图表容器上（用于全局 mouseout 判断）
    let isMouseOnChartContainer = false;

    function getMonthRange(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        return `${year}-${month}`;
    }

    function goToPreviousMonth() {
        currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
        updateCalendar();
    }

    function goToNextMonth() {
        currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
        updateCalendar();
    }

    function buildCustomCalendarData(
        calendarDates: Record<string, DailyNoteCalendarEntry>,
        month: string,
    ) {
        const [year, monthStr] = month.split("-");
        const monthNum = parseInt(monthStr, 10);
        const yearNum = parseInt(year, 10);
        const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

        const dates = [];

        for (let i = 1; i <= daysInMonth; i++) {
            const dayStr = String(i).padStart(2, "0");
            const dateStr = `${year}-${monthStr}-${dayStr}`;
            const note = calendarDates[dateStr];
            const hasJournal = !!note;
            dates.push({
                name: dateStr,
                value: [dateStr, hasJournal ? note!.id : ""],
            });
        }

        return dates;
    }

    function formatMonthTitle(date: Date): string {
        const options: Intl.DateTimeFormatOptions = {
            year: "numeric",
            month: "long",
        };
        return localizedDate(date, options);
    }

    onMount(async () => {
        isDestroyed = false;
        const result = await getLatestDailyNotesWithStatus(plugin, useBuiltinDocIcon);
        if (isDestroyed) return;
        calendarDates = result.calendarDates ?? Object.fromEntries(result.items.map((note) => [getDailyNoteDate(note), note]));
        dailyNotesReadFailed = result.status === "error";
        dailyNotesLimited = result.status === "limited";
        dailyNotesModeLabel = result.status === "error" ? widgetMessage("widget.docs.couldNotRead") : result.mode === "index" ? widgetMessage("widget.docs.indexMode") : result.mode === "scoped_filetree" ? widgetMessage("widget.docs.limitedFolders") : widgetMessage("widget.docs.approximateResults");
        dailyNotesStatusMessage = result.message || dailyNotesStatusMessage;

        const sorted = [...result.items].sort((a, b) =>
            getDailyNoteDate(b).localeCompare(getDailyNoteDate(a)) || b.created.localeCompare(a.created),
        );

        displayedDocs = sorted.slice(0, limit);

        chartInitTimeout = window.setTimeout(() => {
            initCalendarChart();
        }, 0);
    });

    function initCalendarChart() {
        if (!chartContainer || isDestroyed) return;

        // 检查容器尺寸是否有效，无效则延后重试
        if (chartContainer.clientWidth === 0 || chartContainer.clientHeight === 0) {
            chartInitTimeout = window.setTimeout(() => {
                if (!isDestroyed) {
                    initCalendarChart();
                }
            }, 100);
            return;
        }

        const myChart = echarts.init(chartContainer);
        const range = getMonthRange(currentDate);

        // 应用主题并渲染
        applyChartTheme(myChart, range);

        // 延后重绘，确保主题样式已稳定
        redrawTimeoutId = window.setTimeout(() => {
            if (!isDestroyed && chartInstance) {
                applyChartTheme(chartInstance, getMonthRange(currentDate));
            }
        }, 100);

        // 监听主题变化
        setupThemeObserver();

        myChart.on("click", (params) => {
            if (
                params.componentType === "series" &&
                params.seriesType === "custom"
            ) {
                const date = params.name;
                const note = calendarDates[date];
                if (note) {
                    if (recentJournalsShowType === "calendar" && !plugin.isMobile) {
                        hideImmediately();
                    }
                    openDocs(plugin, note.id, 0);
                }
            }
        });
        myChart.on("mouseover", (params) => {
            if (
                params.componentType === "series" &&
                params.seriesType === "custom"
            ) {
                const date = params.name;
                const note = calendarDates[date];
                if (note) {
                    // 从原生事件中获取页面级坐标
                    const nativeEvent = params.event?.event as MouseEvent | undefined;
                    const clientX = nativeEvent?.clientX ?? 0;
                    const clientY = nativeEvent?.clientY ?? 0;

                    if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                        // 清除之前的定时器
                        if (calendarFloatDocTimeout) {
                            clearTimeout(calendarFloatDocTimeout);
                        }
                        // 清除 mouseleave timeout（防止新 hover 被旧 timeout 隐藏）
                        if (calendarMouseLeaveTimeout) {
                            clearTimeout(calendarMouseLeaveTimeout);
                            calendarMouseLeaveTimeout = null;
                        }
                        // 设置新的定时器
                        calendarFloatDocTimeout = window.setTimeout(() => {
                            // 使用图表容器作为 referenceElement，传入真实页面坐标
                            if (chartContainer) {
                                createFloatingDocPopupWithPosition(
                                    note,
                                    chartContainer,
                                    clientX,
                                    clientY,
                                    plugin,
                                );
                            }
                            calendarFloatDocTimeout = null;
                        }, latestDailyNotesFloatDocShowTime * 1000);
                    }
                }
            }
        });

        // 使用 globalout 代替 item-level mouseout，避免 child graphic 切换导致频繁隐藏
        myChart.on("globalout", () => {
            if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                // 清除悬浮窗显示定时器
                if (calendarFloatDocTimeout) {
                    clearTimeout(calendarFloatDocTimeout);
                    calendarFloatDocTimeout = null;
                }
                // 延迟后检查鼠标是否真的离开了图表区域
                if (calendarMouseLeaveTimeout) {
                    clearTimeout(calendarMouseLeaveTimeout);
                }
                calendarMouseLeaveTimeout = window.setTimeout(() => {
                    // 只有当鼠标确实不在图表容器上时才隐藏
                    if (!isMouseOnChartContainer) {
                        setMouseOnTrigger(false);
                    }
                    calendarMouseLeaveTimeout = null;
                }, 300);
            }
        });

        // 监听图表容器的鼠标进入/离开，用于辅助判断
        if (chartContainer) {
            chartContainer.addEventListener("mouseenter", () => {
                isMouseOnChartContainer = true;
            });
            chartContainer.addEventListener("mouseleave", () => {
                isMouseOnChartContainer = false;
                // 当真正离开容器时，延迟隐藏 popup
                if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                    if (calendarMouseLeaveTimeout) {
                        clearTimeout(calendarMouseLeaveTimeout);
                    }
                    calendarMouseLeaveTimeout = window.setTimeout(() => {
                        setMouseOnTrigger(false);
                        calendarMouseLeaveTimeout = null;
                    }, 300);
                }
            });
        }

        // 保存图表实例引用
        chartInstance = myChart;
    }

    function getThemeColors() {
        const themeMode = window.siyuan.config.appearance.mode;
        const themeColor1 = getComputedStyle(document.documentElement)
            .getPropertyValue("--b3-theme-surface")
            .trim();
        const themeColor3 = getComputedStyle(document.documentElement)
            .getPropertyValue("--b3-theme-on-primary")
            .trim();
        const themeColor4 = getComputedStyle(document.documentElement)
            .getPropertyValue("--b3-theme-on-background")
            .trim();
        const themeColor5 = getComputedStyle(document.documentElement)
            .getPropertyValue("--b3-theme-primary")
            .trim();

        let themeTextColor = themeColor3;
        if (themeMode === 0) {
            themeTextColor = themeColor4;
        }

        return { themeColor1, themeTextColor, themeColor5 };
    }

    function applyChartTheme(myChart: echarts.ECharts, range: string) {
        const { themeColor1, themeTextColor, themeColor5 } = getThemeColors();

        myChart.setOption({
            tooltip: {
                formatter: (params) => {
                    const date = params.name;
                    const value = params.data?.value;
                    const hasJournal = Array.isArray(value)
                        ? value[1] !== ""
                        : false;
                    return `${date}\n${hasJournal ? widgetMessage("widget.docs.dailyNoteExists") : widgetMessage("widget.docs.noDailyNote")}`;
                },
            },
            calendar: {
                top: 10,
                left: 30,
                right: 10,
                cellSize: ["auto", "auto"],
                range: range,
                itemStyle: {
                    borderWidth: 2,
                    borderColor: "transparent",
                    color: "transparent",
                },
                splitLine: {
                    show: false,
                },
                yearLabel: { show: false },
                monthLabel: { show: false },
                dayLabel: {
                    nameMap: Array.from({ length: 7 }, (_, day) => localizedDate(new Date(2023, 0, day + 1), { weekday: "narrow" })),
                    show: true,
                    fontSize: 12,
                    margin: 10,
                    color: themeTextColor,
                },
            },
            series: {
                type: "custom",
                coordinateSystem: "calendar",
                renderItem: (params, api) => {
                    const cellPoint = api.coord(api.value(0));
                    const cellWidth = params.coordSys.cellWidth;
                    const cellHeight = params.coordSys.cellHeight;

                    const value = api.value(1);
                    const hasJournal = value !== "";
                    const dateFontSize = 14;

                    if (isNaN(cellPoint[0]) || isNaN(cellPoint[1]))
                        return null;

                    const children: echarts.CustomSeriesRenderItemReturn[] = [];

                    // 基础背景块（内缩，形成缝隙感）
                    const padding = 2;
                    children.push({
                        type: "rect",
                        shape: {
                            x: cellPoint[0] - cellWidth / 2 + padding,
                            y: cellPoint[1] - cellHeight / 2 + padding,
                            width: cellWidth - padding * 2,
                            height: cellHeight - padding * 2,
                            r: 3,
                        },
                        style: {
                            fill: themeColor1,
                            opacity: 0.3,
                        },
                    });

                    const dateValue = new Date(api.value(0));
                    const year = dateValue.getFullYear();
                    const month = String(dateValue.getMonth() + 1).padStart(2, "0");
                    const day = String(dateValue.getDate()).padStart(2, "0");
                    const currentDateStr = `${year}-${month}-${day}`;

                    const now = new Date();
                    const yearNow = now.getFullYear();
                    const monthNow = String(now.getMonth() + 1).padStart(2, "0");
                    const dayNow = String(now.getDate()).padStart(2, "0");
                    const today = `${yearNow}-${monthNow}-${dayNow}`;
                    const isToday = currentDateStr === today;

                    if (isToday) {
                        children.push({
                            type: "rect",
                            shape: {
                                x: cellPoint[0] - cellWidth / 2 + padding,
                                y: cellPoint[1] - cellHeight / 2 + padding,
                                width: cellWidth - padding * 2,
                                height: cellHeight - padding * 2,
                                r: 3,
                            },
                            style: {
                                fill: themeColor5,
                                opacity: 0.5,
                            },
                        });
                    }

                    if (!hasJournal) {
                        children.push({
                            type: "text",
                            style: {
                                x: cellPoint[0] - dateFontSize / 2,
                                y: cellPoint[1] - dateFontSize / 2,
                                text: new Date(api.value(0)).getDate().toString(),
                                fill: "#777",
                                font: api.font({ fontSize: dateFontSize }),
                            },
                        });
                    }

                    if (hasJournal) {
                        const note = calendarDates[currentDateStr];
                        const iconResult = note ? getDocIcon(note) : resolveConfiguredDocIcon(recentJournalsCalendarIcon, "📝");

                        children.push({
                            type: "text",
                            style: {
                                x: cellPoint[0] - cellWidth / 2 + 5,
                                y: cellPoint[1] - cellHeight / 2 + 5,
                                text: new Date(api.value(0)).getDate().toString(),
                                fill: "#777",
                                font: api.font({ fontSize: 14 }),
                            },
                        });

                        if (iconResult.type === "image") {
                            // 图片型图标使用 ECharts image 类型
                            children.push({
                                type: "image",
                                style: {
                                    x: cellPoint[0] - recentJournalsCalendarIconSize / 2,
                                    y: cellPoint[1] - recentJournalsCalendarIconSize / 2,
                                    width: recentJournalsCalendarIconSize,
                                    height: recentJournalsCalendarIconSize,
                                    image: iconResult.value,
                                },
                            });
                        } else {
                            // 文本型图标（emoji 或默认图标）
                            children.push({
                                type: "text",
                                style: {
                                    x: cellPoint[0],
                                    y: cellPoint[1],
                                    text: iconResult.value,
                                    font: api.font({
                                        fontSize: recentJournalsCalendarIconSize,
                                    }),
                                },
                            });
                        }
                    }

                    return {
                        type: "group",
                        children,
                    };
                },
                dimensions: [undefined, { type: "ordinal" }],
                data: buildCustomCalendarData(calendarDates, range),
            },
        });

        // 触发 resize 确保布局正确
        myChart.resize();
    }

    function getThemeSignature(): string {
        const mode = window.siyuan?.config?.appearance?.mode ?? 0;
        const surface = getComputedStyle(document.documentElement).getPropertyValue("--b3-theme-surface").trim();
        const background = getComputedStyle(document.documentElement).getPropertyValue("--b3-theme-background").trim();
        const primary = getComputedStyle(document.documentElement).getPropertyValue("--b3-theme-primary").trim();
        const onBackground = getComputedStyle(document.documentElement).getPropertyValue("--b3-theme-on-background").trim();
        return `${mode}|${surface}|${background}|${primary}|${onBackground}`;
    }

    function scheduleThemeUpdate() {
        if (themeScheduleTimeout) {
            clearTimeout(themeScheduleTimeout);
        }
        themeScheduleTimeout = window.setTimeout(() => {
            if (isDestroyed) return;
            const newSignature = getThemeSignature();
            if (newSignature !== lastThemeSignature) {
                lastThemeSignature = newSignature;
                if (chartInstance) {
                    applyChartTheme(chartInstance, getMonthRange(currentDate));
                }
            }
        }, 50);
    }

    function setupThemeObserver() {
        // 初始化主题签名
        lastThemeSignature = getThemeSignature();

        // 观察 document.documentElement 和 document.body 的属性变化
        themeObserver = new MutationObserver(() => {
            if (isDestroyed) return;
            // 调度主题更新（去重 + 延后）
            scheduleThemeUpdate();
        });

        // 观察 html 和 body 的 class/style 变化
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class", "style", "data-theme"],
        });

        if (document.body) {
            themeObserver.observe(document.body, {
                attributes: true,
                attributeFilter: ["class", "style", "data-theme"],
            });
        }

        // 观察 head 中的主题样式表变化
        const headObserver = new MutationObserver((mutations) => {
            if (isDestroyed) return;
            for (const mutation of mutations) {
                if (mutation.type === "childList") {
                    const addedNodes = Array.from(mutation.addedNodes);
                    const hasThemeStyle = addedNodes.some((node: any) => {
                        if (node.nodeName === "LINK" || node.nodeName === "STYLE") {
                            const href = node.getAttribute?.("href") || "";
                            return href.includes("theme") || href.includes("appearance");
                        }
                        return false;
                    });
                    if (hasThemeStyle) {
                        scheduleThemeUpdate();
                    }
                }
            }
        });

        headObserver.observe(document.head, {
            childList: true,
        });

        // 保存引用以便清理
        (themeObserver as any)._headObserver = headObserver;

        // 设置 ResizeObserver 监听容器尺寸变化
        setupResizeObserver();

        // 监听页面可见性变化
        document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    function scheduleChartResize() {
        if (resizeRafId) {
            cancelAnimationFrame(resizeRafId);
        }
        resizeRafId = requestAnimationFrame(() => {
            resizeRafId = null;
            if (isDestroyed || !chartInstance || !chartContainer) return;
            if (chartContainer.clientWidth > 0 && chartContainer.clientHeight > 0) {
                chartInstance.resize();
            }
        });
    }

    function setupResizeObserver() {
        if (!chartContainer || typeof ResizeObserver === "undefined") return;

        resizeObserver = new ResizeObserver(() => {
            if (isDestroyed) return;
            scheduleChartResize();
        });

        resizeObserver.observe(chartContainer);
    }

    function handleVisibilityChange() {
        if (document.visibilityState === "visible" && !isDestroyed) {
            scheduleChartResize();
        }
    }

    function updateCalendar() {
        if (!chartContainer) return;

        const myChart = echarts.getInstanceByDom(chartContainer);
        if (!myChart) return;

        const range = getMonthRange(currentDate);

        // 重新应用主题并更新数据
        applyChartTheme(myChart, range);
    }

    onDestroy(() => {
        isDestroyed = true;

        // 清理所有 timeout
        if (listFloatDocTimeout) clearTimeout(listFloatDocTimeout);
        if (calendarFloatDocTimeout) clearTimeout(calendarFloatDocTimeout);
        if (listMouseLeaveTimeout) clearTimeout(listMouseLeaveTimeout);
        if (calendarMouseLeaveTimeout) clearTimeout(calendarMouseLeaveTimeout);
        if (chartInitTimeout) clearTimeout(chartInitTimeout);
        if (redrawTimeoutId) clearTimeout(redrawTimeoutId);

        // 清理主题调度 timeout
        if (themeScheduleTimeout) {
            clearTimeout(themeScheduleTimeout);
            themeScheduleTimeout = null;
        }

        // 断开主题观察器
        if (themeObserver) {
            themeObserver.disconnect();
            // 断开 head observer
            if ((themeObserver as any)._headObserver) {
                (themeObserver as any)._headObserver.disconnect();
            }
            themeObserver = null;
        }

        // 断开 ResizeObserver
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }

        // 取消 resize raf
        if (resizeRafId) {
            cancelAnimationFrame(resizeRafId);
            resizeRafId = null;
        }

        // 移除 visibilitychange 监听
        document.removeEventListener("visibilitychange", handleVisibilityChange);

        // 销毁 ECharts 实例
        if (chartInstance) {
            chartInstance.dispose();
            chartInstance = null;
        }
    });
</script>

<div class="content-display" class:mobile-journals={isMobilePlacement} data-widget-part="root">
    {#if dailyNotesLimited}<p class="daily-data-status" role="status">{dailyNotesModeLabel}：{dailyNotesStatusMessage}</p>{/if}
    {#if dailyNotesReadFailed}
        <div class="daily-empty-state" data-widget-part="empty" role="status"><strong>{widgetMessage("widget.docs.couldNotReadDailyNotes")}</strong><span>{dailyNotesStatusMessage}</span></div>
    {:else if recentJournalsShowType == "list"}
        <WidgetSemanticTitle
            widgetType="recent-journals"
            configuredTitle="📓最近日记"
            semanticLabel={widgetMessage("widget.recentJournals.title")}
            fallbackIcon="iconCalendar"
            compact={isMobilePlacement}
            summary={isMobilePlacement ? displayedDocs.length : undefined}
        />
        <div class="hp-widget-body" data-widget-part="body">
        <ul class="document-list" data-widget-part="list">
            {#if displayedDocs.length > 0}
                {#each displayedDocs as doc (doc.id + "-" + doc.updated)}
                    {@const iconResult = getDocIcon(doc)}
                    <li class="document-item" data-widget-part="item">
                        {#if isMobilePlacement}
                            <button type="button" class="hp-mobile-note-row" data-widget-part="primary" onclick={() => openDocs(plugin, doc.id, 0)}>
                                <span class="hp-mobile-note-icon" aria-hidden="true">
                                    {#if useBuiltinDocIcon && iconResult.type === "image"}
                                        <img src={iconResult.value} alt="" />
                                    {:else if useBuiltinDocIcon}
                                        {iconResult.value}
                                    {:else}
                                        <SiyuanIcon name="calendar" size={16} />
                                    {/if}
                                </span>
                                <span class="hp-mobile-note-text">{doc.content || widgetMessage("widget.docs.untitled")}</span>
                            </button>
                        {:else}
                            <div
                                class="document-item-content"
                                data-widget-part="primary"
                                onkeydown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        openDocs(plugin, doc.id, 0);
                                    }
                                }}
                                onclick={() => {
                                    if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                                        hideImmediately();
                                    }
                                    openDocs(plugin, doc.id, 0);
                                }}
                                onmouseenter={(e) => {
                                    if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                                        // 清除之前的定时器
                                        if (listFloatDocTimeout) {
                                            clearTimeout(listFloatDocTimeout);
                                        }
                                        // 设置新的定时器
                                        listFloatDocTimeout = window.setTimeout(() => {
                                            createFloatingDocPopup(doc, e, plugin);
                                            listFloatDocTimeout = null;
                                        }, latestDailyNotesFloatDocShowTime * 1000);
                                    }
                                }}
                                onmouseleave={() => {
                                    if (showLatestDailyNotesFloatDoc && !plugin.isMobile) {
                                        // 清除悬浮窗显示定时器
                                        if (listFloatDocTimeout) {
                                            clearTimeout(listFloatDocTimeout);
                                            listFloatDocTimeout = null;
                                        }
                                        // 清除之前的 mouseleave timeout
                                        if (listMouseLeaveTimeout) {
                                            clearTimeout(listMouseLeaveTimeout);
                                        }
                                        listMouseLeaveTimeout = window.setTimeout(() => {
                                            setMouseOnTrigger(false);
                                            listMouseLeaveTimeout = null;
                                        }, 150);
                                    }
                                }}
                                role="button"
                                tabindex="0"
                                aria-current={getDailyNoteDate(doc) === formatLocalDate(new Date()) ? "date" : undefined}
                                aria-label={widgetMessage("widget.docs.openDailyNote", { value1: String(doc.content) })}
                            >
                                {#if iconResult.type === "image"}
                                    <img class="doc-icon-image" src={iconResult.value} alt="" />
                                {:else}
                                    <span class="doc-icon">{iconResult.value}</span>
                                {/if}
                                <span class="doc-title" data-widget-part="primary" title={doc.content || widgetMessage("widget.docs.untitled")}>{doc.content || widgetMessage("widget.docs.untitled")}</span>
                            </div>
                        {/if}
                    </li>
                {/each}
            {:else}
                <div class="daily-empty-state" data-widget-part="empty">
                    <strong>{widgetMessage("widget.docs.noDailyNotesToShow")}</strong>
                    <span>{dailyNotesStatusMessage}</span>
                </div>
            {/if}
        </ul>
        </div>
    {:else}
        <div class="widget-title-container" data-widget-part="header">
            <button
                class="nav-button prev"
                title={widgetMessage("widget.docs.previousMonth")}
                onclick={goToPreviousMonth}
            >
                <SiyuanIcon name="previous" size={16} />
            </button>
            <p class="widget-title-calendar">{formatMonthTitle(currentDate)}</p>
            <button
                class="nav-button next"
                title={widgetMessage("widget.docs.nextMonth")}
                onclick={goToNextMonth}
            >
                <SiyuanIcon name="next" size={16} />
            </button>
        </div>
        <div bind:this={chartContainer} class="calendar-chart-container" data-widget-part="body"></div>
    {/if}
</div>

<style lang="scss">
    .daily-data-status {
        margin: 0 0 0.5rem;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light, #888);
    }
    .hp-widget-body {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        padding: 10px;
        box-sizing: border-box;

        .widget-title-container {
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 0.5rem;
            margin-bottom: 0.2rem;

            .widget-title-calendar {
                font-size: 18px;
                font-weight: 600;
                white-space: nowrap;
            }

            .nav-button {
                border: none;
                border-radius: 50%;
                width: 20px;
                height: 20px;
                display: flex;
                justify-content: center;
                align-items: center;
                cursor: pointer;
                font-size: 14px;
                transition: all 0.2s ease;
                background-color: var(--b3-theme-surface, #f7f7f7);
            }

            .nav-button:hover {
                background-color: var(--b3-list-icon-hover, rgba(0, 0, 0, 0.06));
                transform: scale(1.1);
            }
        }
    }

    .calendar-chart-container {
        width: 100%;
        height: calc(100% - 50px);
        min-height: 200px;
    }

    .nav-button :global(svg) {
        color: var(--b3-theme-primary, #3575f0);
    }

    .document-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
        list-style: none;
        padding-left: 0;
        margin: 0;
        overflow-y: auto;
    }

    .daily-empty-state {
        width: 100%;
        min-height: 120px;
        padding: 16px;
        border: 1px dashed var(--b3-border-color);
        border-radius: 8px;
        color: var(--b3-theme-secondary);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        text-align: center;

        strong {
            color: var(--b3-theme-on-surface);
        }
    }

    .document-item {
        flex: 0 0 auto;
        padding: 0.5rem 0.75rem;
        margin-bottom: 0.5rem;
        background-color: var(--b3-theme-surface, #f7f7f7);
        border-radius: 6px;
        font-size: 14px;
        transition: background-color 0.2s ease;
    }

    .document-item:hover {
        background-color: var(--b3-list-hover, rgba(0, 0, 0, 0.08));
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        text-decoration: underline;
    }

    .document-item-content {
        margin-top: 4px;
        display: block;
        color: var(--b3-theme-primary, #3575f0);
        text-decoration: none;
        font-weight: bold;
        cursor: pointer;
        border: none;
        background-color: transparent;

        &:hover {
            text-decoration: underline;
        }
    }

    .doc-icon-image {
        width: 1.2em;
        height: 1.2em;
        vertical-align: middle;
        margin-right: 0.3em;
    }
    .mobile-journals .daily-empty-state {
        color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
    }
</style>
