<script lang="ts">
    import { onMount } from "svelte";
    import { getLatestDocuments, LATEST_DOCS_DEFAULT_TITLE, type latestDocumentInfo } from "./latestDocs";
    import { openDocs } from "@/components/tools/openDocs";
    import {
        createFloatingDocPopup,
        setMouseOnTrigger,
        hideImmediately,
    } from "@/components/tools/floatingDoc";
    import { resolveBuiltinDocIcon, resolveConfiguredDocIcon, type DocIconResult } from "@/components/tools/docIcon";
    import {
        clampRecentDocsLimit,
        normalizeRecentDocsSortBy,
        type RecentDocsSortBy,
    } from "@/components/tools/siyuanComponentDataApi";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { classifyWidgetTitle } from "@/homepage/theme/widgetPresentation/titleCompatibility";
    import { useI18n } from "@/i18n/svelteI18n";

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const i18n = useI18n(() => plugin);
    const { t } = i18n;

    const parsed = $derived(JSON.parse(contentTypeJson));
    const isMobilePlacement = $derived(placement === "mobile");
    const limit = $derived(clampRecentDocsLimit(parsed.data?.[0]?.limit, 5));
    const title = $derived(parsed.data?.[0]?.latestDocsTitle || LATEST_DOCS_DEFAULT_TITLE);
    const defaultDisplayTitle = t("widget.latestDocs.title");
    const displayTitle = $derived(
        classifyWidgetTitle("latest-docs", title) === "historical-default" ? defaultDisplayTitle : title,
    );
    const prefix = $derived(parsed.data?.[0]?.latestDocsPrefix || "📄");
    const latestDocsSortBy = $derived(
        normalizeRecentDocsSortBy(
            parsed.data?.[0]?.latestDocsSortBy,
            parsed.data?.[0]?.ensureOpenDocs ? "openAt" : "updated",
        ),
    );
    const showLatestDocDetails = $derived(parsed.data?.[0]?.showLatestDocDetails ?? true);
    const showLatestDocFloatDoc =
        $derived(parsed.data?.[0]?.showLatestDocFloatDoc ?? true);
    const latestDocsFloatDocShowTime =
        $derived(parsed.data?.[0]?.latestDocsFloatDocShowTime || 0.1);
    const useBuiltinDocIcon = $derived(parsed.data?.[0]?.useBuiltinDocIcon ?? false);

    // 获取文档图标（优先内置图标，否则回退到前缀）
    function getDocIcon(doc: latestDocumentInfo): DocIconResult {
        if (useBuiltinDocIcon) {
            const builtin = resolveBuiltinDocIcon(doc);
            if (builtin) return builtin;
        }
        return resolveConfiguredDocIcon(prefix, "📄");
    }

    // 文档数据源
    let displayedDocs: latestDocumentInfo[] = $state([]);
    let loadState = $state<"loading" | "ready" | "error">("loading");

    // 组件销毁后丢弃异步 SQL 结果，避免更新已卸载状态
    let isDestroyed = false;

    // 悬浮窗定时器
    let floatDocTimeout: number | null = $state(null);
    let mouseLeaveTimeout: number | null = $state(null);

    // 清理所有悬浮预览相关的 timeout
    function clearFloatDocTimeouts() {
        if (floatDocTimeout) {
            clearTimeout(floatDocTimeout);
            floatDocTimeout = null;
        }
        if (mouseLeaveTimeout) {
            clearTimeout(mouseLeaveTimeout);
            mouseLeaveTimeout = null;
        }
    }

    async function loadDocuments(): Promise<void> {
        loadState = "loading";
        try {
            const docs = await getLatestDocuments(
                parsed.data?.[0]?.docNotebookId,
                parsed.data?.[0]?.ensureOpenDocs,
                useBuiltinDocIcon,
                latestDocsSortBy,
                limit,
            );
            if (isDestroyed) return;
            displayedDocs = docs;
            loadState = "ready";
        } catch {
            if (!isDestroyed) loadState = "error";
        }
    }

    onMount(() => {
        void loadDocuments();
        return () => {
            isDestroyed = true;
            clearFloatDocTimeouts();
        };
    });

    function getTimeAgo(updated: string): string {
        if (!/^\d{14}/.test(updated)) return t("widget.latestDocs.unknownTime");
        const year = Number(updated.slice(0, 4));
        const month = Number(updated.slice(4, 6)) - 1;
        const day = Number(updated.slice(6, 8));
        const docDate = new Date(year, month, day, Number(updated.slice(8, 10)), Number(updated.slice(10, 12)));
        if (docDate.getMonth() !== month || docDate.getDate() !== day) return t("widget.latestDocs.unknownTime");
        const today = new Date();
        const docDay = Date.UTC(year, month, day);
        const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
        const difference = (docDay - todayDay) / 86400000;
        if (difference !== 0) return i18n.relativeTime(difference, "day");
        const time = i18n.date(docDate, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
        return t("widget.latestDocs.today", { time });
    }

    function getDocTime(doc: latestDocumentInfo): string {
        return doc.recentTime || doc.updated || "";
    }

    function getTimeLabel(doc: latestDocumentInfo): string {
        const sortBy = doc.recentSortBy ?? latestDocsSortBy;
        return t(`widget.latestDocs.time.${sortBy}`, { time: getTimeAgo(getDocTime(doc)) });
    }
</script>

{#snippet documentStatus()}
    {#if loadState === "loading"}
        {t("common.loading")}
    {:else if loadState === "error"}
        {t("widget.latestDocs.error")}
        <button type="button" class="b3-button b3-button--text" onclick={loadDocuments}>{t("common.retry")}</button>
    {:else}
        {t("widget.latestDocs.empty")}
    {/if}
{/snippet}

{#if isMobilePlacement}
    <div class="mobile-latest-docs-widget" data-widget-part="root">
        <header class="mobile-latest-docs-header" data-widget-part="header">
            <div>
                <h3>{displayTitle}</h3>
            </div>
            <span class="mobile-latest-docs-count">{displayedDocs.length}</span>
        </header>

        <div class="mobile-latest-docs-list" data-widget-part="body">
            {#if displayedDocs.length > 0}
                {#each displayedDocs as doc (doc.id + "-" + doc.updated)}
                    {@const iconResult = getDocIcon(doc)}
                    {@const docTitle = doc.content || t("widget.latestDocs.untitled")}
                    <button type="button" class="mobile-doc-row" aria-label={t("widget.latestDocs.open", { title: docTitle })} onclick={() => openDocs(plugin, doc.id, 0)}>
                        <span class="mobile-doc-icon">
                            {#if iconResult.type === "image"}
                                <img src={iconResult.value} alt="" />
                            {:else}
                                {iconResult.value}
                            {/if}
                        </span>
                        <span class="mobile-doc-main">
                            <strong title={docTitle}>{docTitle}</strong>
                            {#if showLatestDocDetails}
                                <small>{getTimeLabel(doc)}</small>
                            {/if}
                        </span>
                    </button>
                {/each}
            {:else}
                <div class="mobile-doc-empty" role="status">{@render documentStatus()}</div>
            {/if}
        </div>
    </div>
{:else}
    <div class="content-display" data-widget-part="root">
        <WidgetSemanticTitle
            widgetType="latest-docs"
            configuredTitle={title}
            semanticLabel={defaultDisplayTitle}
            {defaultDisplayTitle}
            fallbackIcon="iconFile"
        />
        <div class="hp-widget-body" data-widget-part="body">
        <ul class="document-list" data-widget-part="list">
            {#if displayedDocs.length > 0}
                {#each displayedDocs as doc (doc.id + "-" + doc.updated)}
                    {@const iconResult = getDocIcon(doc)}
                    {@const docTitle = doc.content || t("widget.latestDocs.untitled")}
                    <li class="document-item" data-widget-part="item">
                        <div
                            class="document-item-content"
                            data-widget-part="primary"
                            onkeydown={(e) =>
                                e.key === "Enter" && openDocs(plugin, doc.id, 0)}
                            onclick={() => {
                                if (showLatestDocFloatDoc && !plugin.isMobile) {
                                    hideImmediately();
                                }
                                openDocs(plugin, doc.id, 0);
                            }}
                            onmouseenter={(e) => {
                                if (showLatestDocFloatDoc && !plugin.isMobile) {
                                    // 清除之前的定时器
                                    if (floatDocTimeout) {
                                        clearTimeout(floatDocTimeout);
                                    }
                                    // 设置新的定时器
                                    floatDocTimeout = window.setTimeout(() => {
                                        createFloatingDocPopup(doc, e, plugin);
                                        floatDocTimeout = null;
                                    }, latestDocsFloatDocShowTime * 1000);
                                }
                            }}
                            onmouseleave={() => {
                                if (showLatestDocFloatDoc && !plugin.isMobile) {
                                    // 清除悬浮窗显示定时器
                                    if (floatDocTimeout) {
                                        clearTimeout(floatDocTimeout);
                                        floatDocTimeout = null;
                                    }
                                    // 清除之前的 mouseleave timeout
                                    if (mouseLeaveTimeout) {
                                        clearTimeout(mouseLeaveTimeout);
                                    }
                                    // 使用配置的延迟时间，确保用户有足够时间查看弹窗
                                    mouseLeaveTimeout = window.setTimeout(() => {
                                        setMouseOnTrigger(false);
                                        mouseLeaveTimeout = null;
                                    }, 150);
                                }
                            }}
                            role="button"
                            tabindex="0"
                            aria-label={t("widget.latestDocs.open", { title: docTitle })}
                        >
                            {#if iconResult.type === "image"}
                                <img class="doc-icon-image" src={iconResult.value} alt="" />
                            {:else}
                                <span class="doc-icon">{iconResult.value}</span>
                            {/if}
                            <span class="doc-title" data-widget-part="primary" title={doc.content || t("widget.latestDocs.untitled")}>{docTitle}</span>
                        </div>
                        {#if showLatestDocDetails}
                            <div class="document-updated-container" data-widget-part="meta">
                                <span class="document-updated">
                                    {getTimeLabel(doc)}
                                </span>
                            </div>
                        {/if}
                    </li>
                {/each}
            {:else}
                <li data-widget-part="empty" role="status">{@render documentStatus()}</li>
            {/if}
        </ul>
        </div>
    </div>
{/if}

<style lang="scss">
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
        padding: 1rem;
        box-sizing: border-box;
        background-color: var(--bg3-color-dark);
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);

        .document-list {
            list-style: none;
            padding-left: 0;
            margin: 0;
            overflow-y: auto;
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
            grid-gap: 1rem;
            align-items: start;
        }

        .document-item {
            padding: 0.5rem 0.75rem;
            background-color: var(--b3-theme-surface);
            border-radius: 6px;
            font-size: 14px;
            transition: background-color 0.2s ease;
            break-inside: avoid;
            display: flex;
            flex-direction: column;

            &:hover {
                background-color: var(--b3-list-hover);
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
            }

            .document-item-content {
                margin-top: 4px;
                display: block;
                color: var(--b3-theme-primary);
                text-decoration: none;
                font-weight: bold;
                cursor: pointer;
                flex-grow: 1;

                &:hover {
                    text-decoration: underline;
                }
            }

            .document-updated-container {
                font-size: 12px;
                margin-left: 0;
                margin-top: 4px;
            }

            .doc-icon-image {
                width: 1.2em;
                height: 1.2em;
                vertical-align: middle;
                margin-right: 0.3em;
            }
        }
    }

    .mobile-latest-docs-widget {
        width: 100%;
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px;
        box-sizing: border-box;
        background: linear-gradient(
            180deg,
            color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-background)),
            color-mix(in srgb, var(--b3-theme-primary) 2%, var(--b3-theme-background))
        );
    }

    .mobile-latest-docs-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-height: 24px;

        h3 {
            margin: 0;
            font-size: 14px;
            line-height: 1.15;
            color: var(--b3-theme-on-background);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    .mobile-latest-docs-count {
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--b3-theme-primary) 12%, var(--b3-theme-surface));
        color: var(--b3-theme-primary);
        font-size: 12px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .mobile-latest-docs-list {
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .mobile-doc-row {
        min-height: 44px;
        padding: 5px;
        border: none;
        border-radius: 10px;
        background: var(--hp-mobile-note-surface, color-mix(in srgb, var(--b3-theme-surface) 78%, transparent));
        color: inherit;
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr);
        align-items: center;
        gap: 6px;
        text-align: left;
    }

    .mobile-doc-icon {
        width: 28px;
        height: 28px;
        border-radius: 9px;
        background: color-mix(in srgb, var(--b3-theme-primary) 9%, var(--b3-theme-background));
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 15px;

        img {
            width: 18px;
            height: 18px;
            object-fit: contain;
        }
    }

    .mobile-doc-main {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;

        strong {
            min-width: 0;
            color: var(--b3-theme-on-background);
            font-size: 14px;
            line-height: 1.3;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        small {
            color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            font-size: 11px;
            line-height: 1.2;
        }
    }

    .mobile-doc-empty {
        padding: 6px 8px;
        color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
        font-size: 12px;
        text-align: center;
    }
</style>
