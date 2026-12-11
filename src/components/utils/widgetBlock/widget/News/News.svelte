<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { forwardProxy, forwardProxyChecked } from "@/api";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import { assertWidgetHttpStatus, DESKTOP_WIDGET_TIMEOUT, describeDesktopWidgetFailure, getHeadlineLink } from "@/utils/desktopWidgetRequest";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const mobile = $derived(placement === "mobile");

    const parsedContent = $derived(JSON.parse(contentTypeJson));
    const NewsType = $derived(parsedContent.data?.NewsType || "daily-news-bulletin");

    const BULLETIN_SOURCES: Record<string, { src: string; alt: string }> = {
        "daily-news-bulletin": { src: "https://zj.v.api.aa1.cn/api/60s/", alt: "60s" },
        "daily-news-bulletin-v2": { src: "https://zj.v.api.aa1.cn/api/60s-v2/?cc=奈斯猫", alt: "60s" },
        "daily-news-bulletin-v3": { src: "https://v.api.aa1.cn/api/60s-v3/?cc=国内要闻", alt: widgetMessage("widget.news.chinaHeadlines") },
        "daily-news-bulletin-weather": { src: "https://www.apii.cn/api/60s-v5/", alt: widgetMessage("widget.news.newsAndWeather") },
    };

    type LoadState = "loading" | "ready" | "failed" | "empty";

    const bulletin = $derived(BULLETIN_SOURCES[NewsType]);
    const isZhihu = $derived(NewsType === "daily-news-zhihu");

    let newsList: any = $state();
    let loadState = $state<LoadState>("loading");
    let loadError = $state("");
    let advancedEnabled = $state(false);
    let retryToken = $state(0);
    let requestVersion = 0;
    let classicDesktop = $state(false);
    const headlines = $derived(Array.isArray(newsList) ? newsList.filter((item) => typeof item?.title === "string" && item.title.trim()) : []);

    const bulletinUrl = $derived.by(() => {
        if (!bulletin) return "";
        if (retryToken === 0) return bulletin.src;
        const separator = bulletin.src.includes("?") ? "&" : "?";
        return `${bulletin.src}${separator}hp_retry=${retryToken}`;
    });

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
        if (isZhihu) {
            void getZhihuDailyNews();
        } else if (!bulletin) {
            loadState = "empty";
        }
        return () => { requestVersion += 1; };
    });

    $effect(() => {
        if (!classicDesktop || !advancedEnabled || !bulletin || loadState !== "loading") return;
        const deadline = setTimeout(() => {
            loadError = widgetMessage("widget.news.newsImageRequestTimedOut");
            loadState = "failed";
        }, DESKTOP_WIDGET_TIMEOUT);
        return () => clearTimeout(deadline);
    });

    async function getZhihuDailyNews(): Promise<void> {
        const version = ++requestVersion;
        loadState = "loading";
        loadError = "";
        newsList = undefined;
        try {
            const repo = await (classicDesktop ? forwardProxyChecked : forwardProxy)(
                "https://v.api.aa1.cn/api/zhihu-news/index.php?aa1=xiarou",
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
                throw new Error(widgetMessage("widget.news.theSourceReturnedInvalidData"));
            }
            const list = Array.isArray(responseBody?.news) ? responseBody.news : null;
            if (!list || (!classicDesktop && list.length === 0)) throw new Error(widgetMessage("widget.news.theSourceDidNotReturnANewsList"));
            newsList = list;
            loadState = classicDesktop && list.length === 0 ? "empty" : "ready";
        } catch (error) {
            if (version !== requestVersion) return;
            console.error("获取知乎日报失败:", error);
            loadError = classicDesktop ? describeDesktopWidgetFailure(error, widgetMessage)
                : error instanceof Error && !/Unexpected token|not valid JSON/i.test(error.message) ? error.message : widgetMessage("widget.news.theSourceReturnedInvalidData");
            loadState = "failed";
        }
    }

    function handleImageError(): void {
        loadState = "failed";
        loadError = widgetMessage("widget.news.couldNotLoadTheNewsImage");
    }

    function retry(): void {
        if (loadState === "loading") return;
        if (!bulletin && !isZhihu) return;
        loadState = "loading";
        loadError = "";
        retryToken += 1;
        if (isZhihu) void getZhihuDailyNews();
    }
</script>

<div class="content-display" class:mobile use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if advancedEnabled}
        <div class="News-content">
            {#if classicDesktop}
                <header class="classic-life-header">
                    <WidgetSemanticTitle widgetType="News" configuredTitle={widgetMessage("widget.news.title")} semanticLabel={widgetMessage("widget.news.title")} fallbackIcon="globe" />
                    <button type="button" class="classic-refresh" disabled={loadState === "loading"} onclick={retry}>{widgetMessage("widget.news.refresh")}</button>
                </header>
                <div class="classic-news-body">
                    {#if bulletin && (loadState === "loading" || loadState === "ready")}
                        {#key bulletinUrl}
                            <img class="classic-bulletin" class:bulletin-pending={loadState === "loading"} src={bulletinUrl} alt={bulletin.alt}
                                onload={() => { loadState = "ready"; }} onerror={handleImageError} />
                        {/key}
                    {/if}
                    {#if loadState === "failed" || loadState === "empty" || loadState === "loading" || (isZhihu && !headlines.length)}
                        <WidgetFeedback title={loadState === "failed" ? widgetMessage("widget.news.couldNotLoadNews") : loadState === "loading" ? widgetMessage("widget.news.loadingNews") : widgetMessage("widget.news.noNews")}
                            detail={loadError} failed={loadState === "failed"} loading={loadState === "loading"}
                            onAction={loadState === "loading" ? undefined : retry} />
                    {:else if isZhihu}
                        <ul class="classic-headlines" aria-label={widgetMessage("widget.news.zhihuDaily")}>
                            {#each headlines as news}
                                <li>
                                    <a href={getHeadlineLink(news.url) || undefined} target="_blank" rel="noopener noreferrer" title={news.title}>
                                        <strong>{news.title}</strong>
                                        <small>{widgetMessage("widget.news.zhihuDaily")}{typeof news.time === "string" ? " · " + news.time : ""}</small>
                                    </a>
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
            {:else if mobile && loadState === "failed"}
                <div class="news-state news-state-error" role="alert">
                    <strong>{widgetMessage("widget.news.couldNotLoadNews")}</strong>
                    <small>{loadError || widgetMessage("widget.news.networkRequestFailed")}</small>
                    <button type="button" onclick={retry}>{widgetMessage("common.retry")}</button>
                </div>
            {:else if bulletin}
                <img src={bulletinUrl} alt={bulletin.alt} onerror={handleImageError} />
            {:else if isZhihu}
                <div class="zhihu-content">
                    {#if newsList}
                        <div class="news-grid">
                            {#each newsList as news}
                                <a
                                    href={news.url.replace(/\\/g, "")}
                                    target="_blank"
                                    class="news-card"
                                >
                                    <div class="image-container">
                                        <img
                                            src={news.image.replace(/\\/g, "")}
                                            alt={news.title}
                                            loading="lazy"
                                        />
                                    </div>
                                    <div class="title">{news.title}</div>
                                </a>
                            {/each}
                        </div>
                    {:else}
                        <div class="loading">{widgetMessage("mobile.loading")}</div>
                    {/if}
                </div>
            {/if}
        </div>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.news.title")}
                subtitle={widgetMessage("widget.news.seeDailyHeadlinesFromSelectedSources")}
                icon="globe"
                features={[
                    widgetMessage("widget.news.browseDailyHeadlines"),
                    widgetMessage("widget.news.chooseFromSeveralNewsSources"),
                    widgetMessage("widget.news.followCurrentEvents")
                ]}
                highlights={[widgetMessage("widget.news.headlines"), widgetMessage("widget.news.browseBySource"), widgetMessage("widget.news.updatesAutomatically")]}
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

        .News-content {
            width: 100%;
            height: 100%;
            padding: 0.1rem;
            overflow-y: auto;

            img {
                width: 100%;
                height: auto;
                object-fit: contain;
                min-height: 100%;
                max-width: 100%;
            }

            .zhihu-content {
                padding: 12px;

                .news-grid {
                    display: grid;
                    grid-template-columns: repeat(
                        auto-fill,
                        minmax(200px, 1fr)
                    );
                    gap: 16px;
                }

                .news-card {
                    border-radius: 8px;
                    overflow: hidden;
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
                    transition: transform 0.2s;
                    text-decoration: none;
                    color: var(--b3-theme-primary);
                    background-color: var(--b3-theme-surface);

                    &:hover {
                        transform: translateY(-4px);
                    }

                    .image-container {
                        aspect-ratio: 16/9;

                        img {
                            width: 100%;
                            height: 100%;
                            object-fit: cover;
                        }
                    }

                    .title {
                        padding: 12px;
                        font-size: 14px;
                        line-height: 1.4;
                        min-height: 60px;
                        display: -webkit-box;
                        -webkit-box-orient: vertical;
                        overflow: hidden;
                    }
                }

                .loading {
                    text-align: center;
                    padding: 40px;
                    color: var(--b3-theme-primary);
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

    .news-state {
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

    .news-state strong {
        color: var(--b3-theme-on-background);
        font-size: 14px;
        line-height: 1.35;
    }

    .news-state small {
        color: var(--b3-theme-on-surface);
        font-size: 12px;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .news-state button {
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
        .News-content {
            box-sizing: border-box;
        }

        .zhihu-content {
            padding: 8px;

            .news-grid {
                grid-template-columns: minmax(0, 1fr);
                gap: 10px;
            }

            .news-card {
                color: var(--b3-theme-on-surface);

                &:hover {
                    transform: none;
                }

                .image-container {
                    aspect-ratio: 16 / 7;
                }

                .title {
                    display: -webkit-box;
                    min-height: 0;
                    padding: 8px 10px;
                    color: var(--b3-theme-on-background);
                    -webkit-box-orient: vertical;
                    -webkit-line-clamp: 3;
                    line-clamp: 3;
                }
            }

            .loading {
                padding: 24px 12px;
                color: var(--b3-theme-on-surface);
            }
        }
    }
</style>
