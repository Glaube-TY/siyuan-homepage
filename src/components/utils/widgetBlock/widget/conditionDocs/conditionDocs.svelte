<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { openDocs } from "@/components/tools/openDocs";
    import {
        getConditionDocsByKeyword,
        getConditionDocsByTag,
    } from "./conditionDocs";
    import { formatDateShort } from "@/components/tools/formatDate";
    import {
        createFloatingDocPopup,
        setMouseOnTrigger,
        hideImmediately,
    } from "@/components/tools/floatingDoc";
    import { resolveBuiltinDocIcon, resolveConfiguredDocIcon, type DocIconResult } from "@/components/tools/docIcon";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    const { t: widgetMessage, language } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const isMobilePlacement = $derived(placement === "mobile");
    const parsed = $derived(JSON.parse(contentTypeJson));
    const conditionDocsTitle = $derived(parsed.data?.conditionDocsTitle || "📄条件文档");
    const conditionDocsPrefix = $derived(parsed.data?.conditionDocsPrefix || "📄");
    const showConditionDocsDetails =
        $derived(parsed.data?.showConditionDocsDetails ?? true);
    const conditionDocsCondition =
        $derived(parsed.data?.conditionDocsCondition || "keyword");
    const conditionDocsKeyPosition =
        $derived(parsed.data?.conditionDocsKeyPosition || "anywhere");
    const conditionDocsKeyWord = $derived(parsed.data?.conditionDocsKeyWord || "");
    const conditionDocsSortOrder =
        $derived(parsed.data?.conditionDocsSortOrder || "updated");
    const showConditionDocsFloatDoc =
        $derived(parsed.data?.showConditionDocsFloatDoc ?? true);
    const conditionDocsFloatDocShowTime =
        $derived(parsed.data?.conditionDocsFloatDocShowTime || 0.1);
    const conditionDocsTag = $derived(parsed.data?.conditionDocsTag || "");
    const useBuiltinDocIcon = $derived(parsed.data?.useBuiltinDocIcon ?? false);

    let displayedDocs: any[] = $state([]);

    // 组件销毁后丢弃异步 SQL 结果，避免更新已卸载状态
    let isDestroyed = false;

    // 获取文档图标（优先内置图标，否则回退到前缀）
    function getDocIcon(doc: any): DocIconResult {
        if (useBuiltinDocIcon) {
            const builtin = resolveBuiltinDocIcon(doc);
            if (builtin) return builtin;
        }
        return resolveConfiguredDocIcon(conditionDocsPrefix, "📄");
    }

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

    // 模拟加载文档数据
    onMount(() => {
        isDestroyed = false;
        if (conditionDocsCondition === "keyword") {
            getConditionDocsByKeyword(
                conditionDocsKeyPosition,
                conditionDocsKeyWord,
                conditionDocsSortOrder,
                useBuiltinDocIcon,
            ).then((docs) => {
                if (isDestroyed) return;
                displayedDocs = docs;
            });
        } else if (conditionDocsCondition === "tag") {
            getConditionDocsByTag(
                conditionDocsTag,
                conditionDocsSortOrder,
                useBuiltinDocIcon,
            ).then((docs) => {
                if (isDestroyed) return;
                displayedDocs = docs;
            });
        }

        return () => {
            isDestroyed = true;
            clearFloatDocTimeouts();
        };
    });
</script>

<div class="content-display" data-widget-part="root">
    <WidgetSemanticTitle
        widgetType="conditionDocs"
        configuredTitle={conditionDocsTitle}
        semanticLabel={widgetMessage("widget.conditionDocs.title")}
        fallbackIcon="iconFile"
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
                                {#if iconResult.type === "image"}
                                    <img src={iconResult.value} alt="" />
                                {:else}
                                    {iconResult.value}
                                {/if}
                            </span>
                            <span class="hp-mobile-note-text">
                                <strong>{doc.content}</strong>
                                {#if showConditionDocsDetails && conditionDocsSortOrder === "updated"}
                                    <small data-widget-part="meta">{widgetMessage("widget.docs.updated")} {formatDateShort(doc.updated, language)}</small>
                                {:else if showConditionDocsDetails && conditionDocsSortOrder === "created"}
                                    <small data-widget-part="meta">{widgetMessage("widget.docs.created")} {formatDateShort(doc.created, language)}</small>
                                {/if}
                            </span>
                        </button>
                    {:else}
                        <div
                            class="document-item-content"
                            data-widget-part="primary"
                            onkeydown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    openDocs(plugin, doc.id, 0);
                                }
                            }}
                            onmouseenter={(e) => {
                                if (showConditionDocsFloatDoc && !plugin.isMobile &&
                                    window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
                                    // 清除之前的定时器
                                    if (floatDocTimeout) {
                                        clearTimeout(floatDocTimeout);
                                    }
                                    // 设置新的定时器
                                    floatDocTimeout = window.setTimeout(() => {
                                        createFloatingDocPopup(doc, e, plugin);
                                        floatDocTimeout = null;
                                    }, conditionDocsFloatDocShowTime * 1000);
                                }
                            }}
                            onmouseleave={() => {
                                // 延迟隐藏，让用户有时间移入弹窗
                                if (showConditionDocsFloatDoc && !plugin.isMobile) {
                                    // 清除悬浮窗显示定时器
                                    if (floatDocTimeout) {
                                        clearTimeout(floatDocTimeout);
                                        floatDocTimeout = null;
                                    }
                                    // 清除之前的 mouseleave timeout
                                    if (mouseLeaveTimeout) {
                                        clearTimeout(mouseLeaveTimeout);
                                    }
                                    mouseLeaveTimeout = window.setTimeout(() => {
                                        setMouseOnTrigger(false);
                                        mouseLeaveTimeout = null;
                                    }, 150);
                                }
                            }}
                            onclick={() => {
                                // 点击时立即隐藏弹窗并打开文档
                                if (showConditionDocsFloatDoc && !plugin.isMobile) {
                                    hideImmediately();
                                }
                                openDocs(plugin, doc.id, 0);
                            }}
                            role="button"
                            tabindex="0"
                            aria-label={widgetMessage("widget.docs.openDocument", { value1: String(doc.content) })}
                        >
                            {#if iconResult.type === "image"}
                                <img class="doc-icon-image" src={iconResult.value} alt="" />
                            {:else}
                                <span class="doc-icon">{iconResult.value}</span>
                            {/if}
                            <span class="doc-title" data-widget-part="primary" title={doc.content}>{doc.content}</span>
                        </div>
                        {#if showConditionDocsDetails}
                            {#if conditionDocsSortOrder === "updated"}
                                <div class="document-updated-container" data-widget-part="meta" title={formatDateShort(doc.updated, language)}>
                                    <span class="document-updated">
                                        {widgetMessage("widget.docs.updated2")} {formatDateShort(doc.updated, language)}
                                    </span>
                                </div>
                            {:else if conditionDocsSortOrder === "created"}
                                <div class="document-updated-container" data-widget-part="meta" title={formatDateShort(doc.created, language)}>
                                    <span class="document-updated">
                                        {widgetMessage("widget.docs.created2")} {formatDateShort(doc.created, language)}
                                    </span>
                                </div>
                            {/if}
                        {/if}
                    {/if}
                </li>
            {/each}
        {:else}
            <p data-widget-part="empty">{isMobilePlacement ? ((conditionDocsCondition === "keyword" && conditionDocsKeyWord.trim()) || (conditionDocsCondition === "tag" && conditionDocsTag.trim()) ? widgetMessage("widget.docs.noDocumentsMatchTheseFilters") : widgetMessage("widget.docs.noFiltersConfigured")) : widgetMessage("widget.latestDocs.empty")}</p>
        {/if}
    </ul>
    </div>
</div>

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

        :global(.hp-widget-title) {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 0.5rem;
            padding-bottom: 0.3rem;
            border-bottom: 1px solid var(--b3-border-color);
            text-align: center;
            display: inline-block;
            line-height: 1.2;
        }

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

            @media (hover: hover) and (pointer: fine) {
                &:hover {
                    background-color: var(--b3-list-hover);
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
                }
            }

            &:active {
                background-color: var(--b3-list-active);
            }

            .document-item-content {
                margin-top: 4px;
                display: block;
                color: var(--b3-theme-primary);
                text-decoration: none;
                font-weight: bold;
                cursor: pointer;
                flex-grow: 1;

                @media (hover: hover) and (pointer: fine) {
                    &:hover {
                        text-decoration: underline;
                    }
                }

                &:focus-visible {
                    outline: 2px solid var(--b3-theme-primary);
                    outline-offset: -2px;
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
</style>
