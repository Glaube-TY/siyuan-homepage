<script lang="ts">
    import { onMount } from "svelte";
    import { forwardProxy } from "@/api";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";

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
        "daily-news-bulletin-v3": { src: "https://v.api.aa1.cn/api/60s-v3/?cc=国内要闻", alt: "国内要闻" },
        "daily-news-bulletin-weather": { src: "https://www.apii.cn/api/60s-v5/", alt: "新闻天气" },
    };

    type LoadState = "loading" | "ready" | "failed";

    const bulletin = $derived(BULLETIN_SOURCES[NewsType]);
    const isZhihu = $derived(NewsType === "daily-news-zhihu");

    let newsList: any = $state();
    let loadState = $state<LoadState>("loading");
    let loadError = $state("");
    let advancedEnabled = $state(false);
    let retryToken = $state(0);
    let requestVersion = 0;

    const bulletinUrl = $derived.by(() => {
        if (!bulletin) return "";
        if (retryToken === 0) return bulletin.src;
        const separator = bulletin.src.includes("?") ? "&" : "?";
        return `${bulletin.src}${separator}hp_retry=${retryToken}`;
    });

    onMount(async () => {
        advancedEnabled = plugin.ADVANCED;
        if (isZhihu) {
            await getZhihuDailyNews();
        }
    });

    async function getZhihuDailyNews(): Promise<void> {
        const version = ++requestVersion;
        loadState = "loading";
        loadError = "";
        newsList = undefined;
        try {
            const repo = await forwardProxy(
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
            let responseBody: any;
            try {
                responseBody = typeof repo?.body === "string" ? JSON.parse(repo.body) : repo?.body;
            } catch {
                throw new Error("接口返回数据异常");
            }
            const list = Array.isArray(responseBody?.news) ? responseBody.news : null;
            if (!list || list.length === 0) throw new Error("接口未返回新闻列表");
            newsList = list;
            loadState = "ready";
        } catch (error) {
            if (version !== requestVersion) return;
            console.error("获取知乎日报失败:", error);
            loadError = error instanceof Error && !/Unexpected token|not valid JSON/i.test(error.message)
                ? error.message
                : "接口返回数据异常";
            loadState = "failed";
        }
    }

    function handleImageError(): void {
        loadState = "failed";
        loadError = "新闻图片加载失败";
    }

    function retry(): void {
        if (loadState === "loading") return;
        loadState = "loading";
        loadError = "";
        retryToken += 1;
        if (isZhihu) void getZhihuDailyNews();
    }
</script>

<div class="content-display" class:mobile>
    {#if advancedEnabled}
        <div class="News-content">
            {#if mobile && loadState === "failed"}
                <div class="news-state news-state-error" role="alert">
                    <strong>新闻加载失败</strong>
                    <small>{loadError || "网络请求失败"}</small>
                    <button type="button" onclick={retry}>重试</button>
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
                        <div class="loading">加载中...</div>
                    {/if}
                </div>
            {/if}
        </div>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title="新闻资讯"
                subtitle="每日热点新闻聚合，随时了解最新资讯。"
                icon="globe"
                features={[
                    "每日热点新闻聚合",
                    "多类型新闻分类浏览",
                    "适合关注时事动态"
                ]}
                highlights={["热点新闻", "分类浏览", "实时更新"]}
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
