<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { UapiClient } from "uapi-sdk-typescript";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    import { describeDesktopWidgetFailure, fetchDesktopWidget, getHeadlineLink } from "@/utils/desktopWidgetRequest";
    import { hotSourceCategories } from "./hotSourceCategories";
    const { t: widgetMessage } = useI18n();

    interface Props {
        contentTypeJson?: string;
        placement?: string;
    }

    let { contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const mobile = $derived(placement === "mobile");

    // 热搜通用数据结构定义
    interface HotItem {
        title: string;
        heat: string;
        link: string;
    }

    let hotList: HotItem[] = $state([]);
    let loading: boolean = $state(true);
    let error: string | null = $state(null);
    let widgetTitle: string = $state(widgetMessage("widget.news.trending"));
    let activeSource: string = $state("bilibili");
    let requestVersion = 0;
    let classicDesktop = $state(false);
    let failureDetail = $state("");

    // 解析函数集合
    const parsers = {
        bilibili(data: any): HotItem[] {
            return data.data.map((item) => ({
                title: item.title,
                heat: item.hot,
                link: item.url,
            }));
        },
        baidu(data: any): HotItem[] {
            return data.data.map((item) => ({
                title: item.title,
                heat: item.hot,
                link: item.url,
            }));
        },
        weibo(data: any): HotItem[] {
            return data.data.map((item) => ({
                title: item.title,
                heat: widgetMessage("widget.news.popularity", { value1: String(item.hot.toLocaleString()) }),
                link: item.mobilUrl || item.url,
            }));
        },
        douyin(data: any): HotItem[] {
            return data.data.map((item) => ({
                title: item.word,
                heat: widgetMessage("widget.news.popularity", { value1: String(item.hot_value.toLocaleString()) }),
                link: `https://www.douyin.com/search/${encodeURIComponent(item.word)}`,
            }));
        },
        // 合并处理 uapisSource 相同格式的热榜数据
        zhihu(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        toutiao(data: any): HotItem[] {
            return parseUapisHotData(data, false); // 今日头条热度未知
        },
        kuaishou(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        acfun(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        tieba(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "douban-movie"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "douban-group"(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        hellogithub(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        hupu(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        miyoushe(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        ngabbs(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        v2ex(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "52pojie"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        hostloc(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        coolapk(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        thepaper(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        "qq-news"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        sina(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "sina-news"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "netease-news"(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        huxiu(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        ifanr(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        sspai(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        ithome(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "ithome-xijiayi"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        juejin(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        jianshu(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        guokr(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        "36kr"(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        "51cto"(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        csdn(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        nodeseek(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        lol(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
        genshin(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        honkai(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        starrail(data: any): HotItem[] {
            return parseUapisHotData(data, false);
        },
        weread(data: any): HotItem[] {
            return parseUapisHotData(data);
        },
    };

    // 统一处理 uapisSource 返回的热榜数据
    function parseUapisHotData(data: any, hasHeat: boolean = true): HotItem[] {
        return data.map((item) => ({
            title: item.title,
            heat: hasHeat ? item.hot_value : widgetMessage("widget.news.popularityUnavailable"),
            link: item.url,
        }));
    }

    async function fetchData(source: string) {
        const version = ++requestVersion;
        const desktopBilibili = source === "bilibili" && placement === "homepage";
        activeSource = source;
        loading = true;
        error = null;
        failureDetail = "";
        let url = "";
        let data: any = {};
        if (source === "bilibili") {
            url = desktopBilibili
                ? "https://uapis.cn/api/v1/misc/hotboard?type=bilibili"
                : "https://dailyhotapi.3yu3.top/bilibili";
        } else if (source === "baidu") {
            url = "https://v2.xxapi.cn/api/baiduhot";
        } else if (source === "weibo") {
            url = "https://v2.xxapi.cn/api/weibohot";
        } else if (source === "douyin") {
            url = "https://v2.xxapi.cn/api/douyinhot";
        } else {
            data = await uapisSource(source);
            if (version !== requestVersion) return;
            const parser = parsers[source];
            if (!parser) throw new Error(widgetMessage("widget.news.noParserFor", { value1: String(source) }));
            hotList = parser(data);
            widgetTitle = widgetMessage("widget.news.trends", { value1: String(source === "zhihu"
                    ? "知乎"
                    : source === "toutiao"
                      ? "今日头条"
                      : source === "kuaishou"
                        ? "快手"
                        : source === "acfun"
                          ? "ACFun"
                          : source === "tieba"
                            ? "百度贴吧"
                            : source === "douban-movie"
                              ? "豆瓣电影"
                              : source === "douban-group"
                                ? "豆瓣小组"
                                : source === "hellogithub"
                                  ? "HelloGitHub"
                                  : source === "hupu"
                                    ? "虎扑"
                                    : source === "miyoushe"
                                      ? "米游社"
                                      : source === "ngabbs"
                                        ? "NGA"
                                        : source === "v2ex"
                                          ? "V2EX"
                                          : source === "52pojie"
                                            ? "吾爱破解"
                                            : source === "hostloc"
                                              ? "全球主机交流"
                                              : source === "coolapk"
                                                ? "酷安"
                                                : source === "thepaper"
                                                  ? "澎湃新闻"
                                                  : source === "qq-news"
                                                    ? "腾讯新闻"
                                                    : source === "sina"
                                                      ? "新浪"
                                                      : source === "sina-news"
                                                        ? "新浪新闻"
                                                        : source ===
                                                            "netease-news"
                                                          ? "网易新闻"
                                                          : source === "huxiu"
                                                            ? "虎嗅网"
                                                            : source === "ifanr"
                                                              ? "爱范儿"
                                                              : source ===
                                                                  "sspai"
                                                                ? "少数派"
                                                                : source ===
                                                                    "ithome"
                                                                  ? "IT之家"
                                                                  : source ===
                                                                      "ithome-xijiayi"
                                                                    ? "IT之家·喜加一"
                                                                    : source ===
                                                                        "juejin"
                                                                      ? "掘金"
                                                                      : source ===
                                                                          "jianshu"
                                                                        ? "简书"
                                                                        : source ===
                                                                            "guokr"
                                                                          ? "果壳"
                                                                          : source ===
                                                                              "36kr"
                                                                            ? "36氪"
                                                                            : source ===
                                                                                "51cto"
                                                                              ? "51CTO"
                                                                              : source ===
                                                                                  "csdn"
                                                                                ? "CSDN"
                                                                                : source ===
                                                                                    "nodeseek"
                                                                                  ? "NodeSeek"
                                                                                  : source ===
                                                                                      "lol"
                                                                                    ? "英雄联盟"
                                                                                    : source ===
                                                                                        "genshin"
                                                                                      ? "原神"
                                                                                      : source ===
                                                                                          "honkai"
                                                                                        ? "崩坏3"
                                                                                        : source ===
                                                                                            "starrail"
                                                                                          ? "星穹铁道"
                                                                                          : source ===
                                                                                              "weread"
                                                                                            ? "微信读书"
                                                                                            : "未知") });
            loading = false;
            return;
        }

        try {
            const response = await (classicDesktop || desktopBilibili ? fetchDesktopWidget(url) : fetch(url));
            if (!response.ok) throw new Error(widgetMessage("widget.news.networkRequestFailed2"));
            data = await response.json();
            if (version !== requestVersion) return;

            const parser = parsers[source];
            if (!parser) throw new Error(widgetMessage("widget.news.noParserFor", { value1: String(source) }));

            if (desktopBilibili && !Array.isArray(data?.list)) throw new Error(widgetMessage("widget.news.bilibiliReturnedInvalidData"));
            hotList = desktopBilibili ? parseUapisHotData(data.list) : parser(data);
            widgetTitle = widgetMessage("widget.news.trends", { value1: String(source === "bilibili"
                    ? "哔哩哔哩"
                    : source === "baidu"
                      ? "百度"
                      : source === "weibo"
                        ? "微博"
                        : source === "douyin"
                          ? "抖音"
                          : "未知") });
        } catch (err) {
            if (version !== requestVersion) return;
            if (!desktopBilibili) console.error(err);
            error = widgetMessage("widget.news.couldNotLoad", { value1: String(widgetTitle) });
            if (classicDesktop || desktopBilibili) failureDetail = describeDesktopWidgetFailure(err, widgetMessage);
        } finally {
            if (version === requestVersion) loading = false;
        }
    }

    async function uapisSource(source: string) {
        try {
            const client = new UapiClient("https://uapis.cn");
            const payload = {
                type: source,
            };
            // @ts-ignore - 临时忽略类型检查
            const response = await client.misc.getMiscHotboard(payload);

            // 处理响应数据
            if (response && response.list) {
                return response.list;
            }
        } catch (error) {
            if (classicDesktop) throw error;
            console.error("uapis API调用失败:", error);
            // 可以在这里添加备用处理逻辑
        }
    }

    async function loadSource(source: string): Promise<void> {
        const expectedVersion = requestVersion + 1;
        try {
            await fetchData(source);
        } catch (err) {
            console.error(err);
            if (requestVersion !== expectedVersion) return;
            error = widgetMessage("widget.news.couldNotLoad", { value1: String(widgetTitle) });
            if (classicDesktop) failureDetail = describeDesktopWidgetFailure(err, widgetMessage);
            loading = false;
        }
    }

    function retry(): void {
        if (loading) return;
        void loadSource(activeSource);
    }

    onMount(() => {
        try {
            const config = JSON.parse(contentTypeJson);
            const source = config?.data?.source || "bilibili"; // 默认是 B站
            activeSource = source;
            void loadSource(source);
        } catch (e) {
            console.error("配置解析失败", e);
            error = widgetMessage("widget.news.invalidConfiguration");
            loading = false;
        }
        return () => { requestVersion += 1; };
    });
</script>

<div class="content-display" class:mobile data-widget-part="root" use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if classicDesktop}
        <header class="classic-life-header">
            <WidgetSemanticTitle widgetType="HOT" configuredTitle={widgetMessage("widget.hot.title")} semanticLabel={widgetMessage("widget.hot.title")} fallbackIcon="iconList" />
            <select class="classic-source-select" aria-label={widgetMessage("widget.news.trendingSource")} value={activeSource}
                onchange={(event) => void loadSource(event.currentTarget.value)}>
                {#each hotSourceCategories as group (group.categoryKey)}
                    <optgroup label={widgetMessage(group.categoryKey)}>
                        {#each group.sources as source (source.value)}
                            <option value={source.value}>{"labelKey" in source ? widgetMessage(source.labelKey) : source.label}</option>
                        {/each}
                    </optgroup>
                {/each}
            </select>
        </header>
    {:else}
        <WidgetSemanticTitle widgetType="HOT" configuredTitle={widgetTitle} semanticLabel={widgetMessage("widget.hot.title")} fallbackIcon="iconList" />
    {/if}
    <div class="HOT-content-container" data-widget-part="body">
        {#if classicDesktop && (loading || error || hotList.length === 0)}
            <WidgetFeedback title={loading ? widgetMessage("widget.news.loadingTrendingTopics") : error ? widgetMessage("widget.news.couldNotLoadTrendingTopics") : widgetMessage("widget.news.noTrendingTopics")}
                detail={failureDetail} failed={!!error} {loading} onAction={loading ? undefined : retry} />
        {:else if loading}
            <p data-widget-part="loading">{widgetMessage("mobile.loading")}</p>
        {:else if error}
            {#if mobile}
                <div class="hot-error" role="alert">
                    <p data-widget-part="error">{error}</p>
                    <button type="button" class="hot-retry" onclick={retry}>{widgetMessage("common.retry")}</button>
                </div>
            {:else}
                <p data-widget-part="error">{error}</p>
            {/if}
        {:else}
            <ul class="hot-list" data-widget-part="list">
                {#each hotList as item, index}
                    <li
                        class="hot-item {index < 3 ? 'top-' + (index + 1) : ''}"
                        data-widget-part="item"
                    >
                        <a
                            href={classicDesktop ? getHeadlineLink(item.link) || undefined : item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {#if classicDesktop}
                                <span class="rank" data-widget-part="secondary">{index + 1}</span>
                            {:else if index === 0}
                                <span class="rank-icon">🏆</span>
                            {:else if index === 1}
                                <span class="rank-icon">🥈</span>
                            {:else if index === 2}
                                <span class="rank-icon">🥉</span>
                            {:else}
                                <span class="rank-icon">🔥</span>
                            {/if}

                            {#if !classicDesktop}<span class="rank" data-widget-part="secondary">{index + 1}</span>{/if}
                            <span class="title" title={classicDesktop ? item.title : undefined} data-widget-part="primary">{item.title}</span>
                            <span class="heat" data-widget-part="meta">{item.heat}</span>
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
</div>

<style>
    .content-display :global(.hp-widget-title) {
        font-size: 18px;
        font-weight: 600;
        margin-bottom: 0.5rem;
        padding-bottom: 0.3rem;
        border-bottom: 1px solid var(--b3-border-color);
        text-align: center;
        display: inline-block;
        line-height: 1.2;
    }

    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        padding: 1rem;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }

    .HOT-content-container {
        flex: 1;
        overflow-y: auto;
        padding-right: 0.5rem;
    }

    .hot-list {
        list-style: none;
        padding: 0;
        margin: 0;
    }

    .hot-item {
        background-color: var(--b3-theme-surface);
        border-radius: 8px;
        margin-bottom: 8px;
        padding: 0.75rem 1rem;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
        transition: all 0.2s ease-in-out;
    }

    .hot-item a {
        text-decoration: none;
        display: flex;
        align-items: center;
        font-family: "Segoe UI", sans-serif;
        line-height: 1.5;
    }

    .rank-icon {
        margin-right: 8px;
        font-size: 14px;
    }

    .rank {
        min-width: 24px;
        text-align: center;
        font-weight: bold;
    }

    .title {
        flex: 1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 0.95rem;
        font-weight: 500;
        color: var(--b3-theme-primary);
    }

    .heat {
        background-color: var(--b3-theme-background);
        padding: 2px 6px;
        border-radius: 4px;
        font-weight: 500;
        font-size: 0.8rem;
        width: max-content;
        white-space: nowrap;
    }

    .hot-item:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    }

    .hot-error {
        display: flex;
        min-height: 100%;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        text-align: center;
    }

    .hot-error p {
        margin: 0;
    }

    .hot-retry {
        box-sizing: border-box;
        min-width: 96px;
        min-height: 44px;
        padding: 8px 16px;
        border: 1px solid var(--b3-border-color);
        border-radius: 8px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-background);
        font: inherit;
        cursor: pointer;
        touch-action: manipulation;
    }

    .content-display.mobile {
        padding: 8px;
    }

    .content-display.mobile .hot-item {
        margin-bottom: 6px;
        padding: 0;
    }

    .content-display.mobile .hot-item a {
        gap: 4px;
        min-height: 44px;
        padding: 6px 10px;
        box-sizing: border-box;
    }

    .content-display.mobile .rank-icon {
        margin-right: 4px;
        font-size: 12px;
    }

    .content-display.mobile .rank {
        flex: 0 0 auto;
        min-width: 18px;
        color: var(--b3-theme-on-surface);
    }

    .content-display.mobile .title {
        display: block;
        flex: 1 1 auto;
        min-width: 0;
        max-height: 2.7em;
        overflow: hidden;
        white-space: normal;
        text-overflow: clip;
        overflow-wrap: anywhere;
        word-break: break-word;
        font-feature-settings: "halt";
        line-height: 1.35;
        color: var(--b3-theme-on-background);
    }

    .content-display.mobile .heat {
        flex: 0 0 auto;
        background: color-mix(in srgb, var(--b3-theme-on-background) 10%, transparent);
        color: var(--b3-theme-on-background);
    }

    .content-display.mobile .hot-item:hover {
        transform: none;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }
</style>
