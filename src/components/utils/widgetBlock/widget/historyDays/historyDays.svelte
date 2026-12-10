<script lang="ts">
    import { onMount } from "svelte";
    import { getImage } from "@/components/tools/getImage";
    import { forwardProxy, forwardProxyChecked } from "@/api";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import { assertWidgetHttpStatus, DESKTOP_WIDGET_TIMEOUT, describeDesktopWidgetFailure, splitHistoryHeadline } from "@/utils/desktopWidgetRequest";

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const mobile = $derived(placement === "mobile");

    function parseContentTypeJson(raw: string): any {
        try {
            return JSON.parse(raw || "{}");
        } catch {
            return {};
        }
    }

    const parsedContent = $derived(parseContentTypeJson(contentTypeJson));
    const historyDaysType = $derived(parsedContent.data?.historyDaysType || "list");
    let classicDesktop = $state(false);
    const imageMode = $derived(historyDaysType === "img" || ((mobile || classicDesktop) && historyDaysType === "card"));

    type LoadState = "loading" | "ready" | "failed" | "empty";

    let historyDaysList: any[] = $state([]);
    let historyDaysImage: string = $state("");
    let loadState = $state<LoadState>("loading");
    let loadError = $state("");
    let retryToken = $state(0);
    let requestVersion = 0;

    let advancedEnabled = $state(false);

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
        void loadContent();
        return () => { requestVersion += 1; };
    });

    $effect(() => {
        if (!classicDesktop || !historyDaysImage || loadState !== "loading") return;
        const deadline = setTimeout(() => {
            loadError = "历史图片请求超时";
            loadState = "failed";
        }, DESKTOP_WIDGET_TIMEOUT);
        return () => clearTimeout(deadline);
    });

    async function loadContent(): Promise<void> {
        if (imageMode) {
            await getHistoryDaysImage();
        } else if (mobile || classicDesktop || historyDaysType === "list") {
            await getHistoryDaysList();
        }
    }

    function describeFailure(error: unknown): string {
        if (classicDesktop) return describeDesktopWidgetFailure(error);
        return error instanceof Error && !/Unexpected token|not valid JSON/i.test(error.message)
            ? error.message
            : "接口返回数据异常";
    }

    async function getHistoryDaysList(): Promise<void> {
        const version = ++requestVersion;
        loadState = "loading";
        loadError = "";
        historyDaysList = [];
        try {
            const repo = await (classicDesktop ? forwardProxyChecked : forwardProxy)(
                "https://v2.xxapi.cn/api/history",
                "GET",
                {},
                [
                    {
                        "User-Agent":
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
                    },
                ],
                7000,
                "application/json"
            );
            if (version !== requestVersion) return;
            if (classicDesktop) assertWidgetHttpStatus(repo.status);

            let responseBody: any;
            try {
                responseBody = typeof repo?.body === "string" ? JSON.parse(repo.body) : repo?.body;
            } catch {
                throw new Error("接口返回数据异常");
            }

            if (responseBody?.code === 200 && Array.isArray(responseBody.data)) {
                historyDaysList = classicDesktop ? responseBody.data.filter((event) => typeof event === "string" && event.trim()) : responseBody.data;
                loadState = classicDesktop && historyDaysList.length === 0 ? "empty" : "ready";
                return;
            }
            throw new Error(responseBody?.msg || "接口没有返回历史数据");
        } catch (error) {
            if (version !== requestVersion) return;
            console.error("获取历史事件失败:", error);
            loadError = describeFailure(error);
            loadState = "failed";
        }
    }

    async function getHistoryDaysImage(): Promise<void> {
        const version = ++requestVersion;
        loadState = "loading";
        loadError = "";
        historyDaysImage = "";
        try {
            const separator = retryToken > 0 ? `&hp_retry=${retryToken}` : "";
            const repo = await (classicDesktop ? forwardProxyChecked : forwardProxy)(
                `https://v2.xxapi.cn/api/historypic?return-302${separator}`,
                "GET",
                {},
                [
                    {
                        "User-Agent":
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
                    },
                ],
                7000,
                "application/json"
            );
            if (version !== requestVersion) return;
            if (classicDesktop) assertWidgetHttpStatus(repo.status);

            let responseBody: any;
            try {
                responseBody = typeof repo?.body === "string" ? JSON.parse(repo.body) : repo?.body;
            } catch {
                throw new Error("接口返回数据异常");
            }

            if (responseBody?.code === 200 && responseBody.data) {
                historyDaysImage = plugin.isMobile
                    ? await getImage(responseBody.data)
                    : responseBody.data;
                if (version !== requestVersion) return;
                if (!classicDesktop) loadState = "ready";
                return;
            }
            if (classicDesktop && responseBody?.code === 200) {
                loadState = "empty";
                return;
            }
            throw new Error(responseBody?.msg || "接口没有返回历史图片");
        } catch (error) {
            if (version !== requestVersion) return;
            console.error("获取历史事件图片失败:", error);
            loadError = describeFailure(error);
            loadState = "failed";
        }
    }

    function handleImageError(): void {
        loadState = "failed";
        loadError = "历史图片加载失败";
    }

    function retry(): void {
        if (loadState === "loading") return;
        retryToken += 1;
        void loadContent();
    }
</script>

<div class="content-display" class:mobile use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if advancedEnabled}
        <div class="historyDays-content">
            {#if classicDesktop}
                <header class="classic-life-header">
                    <WidgetSemanticTitle widgetType="historyDays" configuredTitle="历史上的今天" semanticLabel="历史上的今天" fallbackIcon="history" />
                    <button type="button" class="classic-refresh" disabled={loadState === "loading"} onclick={retry}>刷新</button>
                </header>
                <div class="classic-news-body">
                    {#if imageMode && historyDaysImage && (loadState === "ready" || loadState === "loading")}
                        <img class="classic-bulletin" class:bulletin-pending={loadState === "loading"} src={historyDaysImage} alt="历史上的今天"
                            onload={() => { loadState = "ready"; }} onerror={handleImageError} />
                    {/if}
                    {#if loadState !== "ready"}
                        <WidgetFeedback title={loadState === "loading" ? "正在读取历史事件…" : loadState === "empty" ? "暂无历史事件" : "历史数据加载失败"}
                            detail={loadError} failed={loadState === "failed"} loading={loadState === "loading"}
                            onAction={loadState === "loading" ? undefined : retry} />
                    {:else if !imageMode}
                        <ul class="classic-headlines classic-history" aria-label="历史事件">
                            {#each historyDaysList as event}
                                {@const item = splitHistoryHeadline(String(event))}
                                <li title={String(event)}>
                                    {#if item.year}<small>{item.year}</small>{/if}
                                    <strong>{item.headline}</strong>
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
            {:else if mobile && loadState === "failed"}
                <div class="history-state" role="alert">
                    <strong>历史数据加载失败</strong>
                    <small>{loadError || "网络请求失败"}</small>
                    <button type="button" onclick={retry}>重试</button>
                </div>
            {:else if imageMode}
                {#if !mobile || historyDaysImage}
                    <div class="history-days-image">
                        <img src={historyDaysImage} alt="历史上的今天" onerror={handleImageError} />
                    </div>
                {:else if mobile}
                    <div class="history-state" role="status">正在加载历史数据…</div>
                {/if}
            {:else if mobile ? historyDaysList.length > 0 : historyDaysType === "list"}
                <div class="history-days-list">
                    {#each historyDaysList as event}
                        <div class="history-event-card">
                            <p>{event}</p>
                        </div>
                    {/each}
                </div>
            {:else if mobile}
                <div class="history-state" role="status">正在加载历史数据…</div>
            {/if}
        </div>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title="历史上的今天"
                subtitle="查看历史事件，丰富主页内容。"
                icon="history"
                features={[
                    "查看历史事件",
                    "丰富主页内容",
                    "适合知识型主页"
                ]}
                highlights={["历史事件", "知识型", "每日更新"]}
                compact
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);

        .historyDays-content {
            width: 100%;
            height: 100%;
            padding: 0.1rem;
            overflow-y: auto;

            .history-days-list {
                display: flex;
                flex-direction: column;
                gap: 12px;
                padding: 12px;
            }

            .history-event-card {
                background-color: var(--b3-theme-surface);
                border-radius: 8px;
                padding: 12px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
                transition: transform 0.2s;

                &:hover {
                    transform: translateY(-2px);
                }

                p {
                    margin: 0;
                    font-size: 14px;
                    line-height: 1.4;
                    color: var(--b3-theme-on-surface);
                    font-weight: bold; /* 加粗文字 */
                }
            }

            .history-days-image {
                width: 100%;
                height: 100%;
                display: flex;
                justify-content: center;
                align-items: flex-start;
                padding: 12px;

                img {
                    width: 100%;
                    height: auto;
                    object-fit: contain;
                    min-height: 100%;
                    max-width: 100%;
                }
            }
        }

        .content-not-advanced {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;
        }
    }

    .history-state {
        display: flex;
        min-height: 100%;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 12px;
        box-sizing: border-box;
        text-align: center;
        color: var(--b3-theme-on-surface);
    }

    .history-state strong {
        color: var(--b3-theme-on-background);
        font-size: 14px;
        line-height: 1.35;
    }

    .history-state small {
        color: var(--b3-theme-on-surface);
        font-size: 12px;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .history-state button {
        box-sizing: border-box;
        min-width: 96px;
        min-height: 44px;
        margin-top: 2px;
        padding: 8px 16px;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: var(--b3-theme-background);
        color: var(--b3-theme-on-background);
        font: inherit;
        cursor: pointer;
        touch-action: manipulation;
    }

    .content-display.mobile {
        .historyDays-content {
            box-sizing: border-box;
        }

        .history-days-list {
            gap: 8px;
            padding: 8px;
        }

        .history-event-card {
            padding: 10px;

            &:hover {
                transform: none;
            }

            p {
                color: var(--b3-theme-on-background);
                font-weight: 600;
            }
        }

        .history-days-image {
            padding: 8px;
        }
    }
</style>
