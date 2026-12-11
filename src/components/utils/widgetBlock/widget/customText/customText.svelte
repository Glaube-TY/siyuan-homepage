<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { mdToHtml } from "@/components/tools/mdToHtml";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    import WidgetFeedback from "@/homepage/theme/widgetPresentation/components/WidgetFeedback.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        contentTypeJson?: string;
        placement?: string;
    }

    let { contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const mobile = $derived(placement === "mobile");

    let customTextContent = $state("");
    let htmlContent: string = $state("");
    let compactDesktop = $state(false);

    onMount(() => {
        try {
            const data = JSON.parse(contentTypeJson);
            if (
                data.type === "custom-text" &&
                Array.isArray(data.data) &&
                typeof data.data[0]?.customText === "string"
            ) {
                customTextContent = data.data[0].customText;
                htmlContent = mdToHtml(mobile && !customTextContent.trim() ? "" : customTextContent);
            }
        } catch (e) {
            console.error("无法解析 contentTypeJson", e);
        }
    });
</script>

<div class="content-display" class:mobile use:observeCompactDesktopWidget={(compact) => { compactDesktop = compact; }}>
    {#if compactDesktop && !customTextContent.trim()}
        <WidgetFeedback title={widgetMessage("widget.custom.noContentConfigured")} detail={widgetMessage("widget.custom.editTextInWidgetSettings")} />
    {:else if mobile && !htmlContent}
        <p class="text-empty">{widgetMessage("widget.custom.addTextInTheWidgetSettings")}</p>
    {:else}
        <div class="custom-text" {...(compactDesktop ? { role: "region", tabindex: 0, "aria-label": "文字内容" } : {})}>{@html htmlContent}</div>
    {/if}
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        padding: 10px;
        box-sizing: border-box;
    }

    .content-display.mobile {
        min-width: 0;
        min-height: 0;
        color: var(--b3-theme-on-background);
        overflow-wrap: anywhere;
        word-break: break-word;

        .custom-text {
            min-width: 0;
            min-height: 0;
        }

        :global(pre), :global(code) {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            word-break: break-word;
            background: var(--b3-theme-surface);
        }

        :global(table) {
            table-layout: fixed;
        }

        :global(a) {
            color: var(--b3-theme-on-background);
            padding-block: 4px;
            text-underline-offset: 0.16em;
        }

        :global(blockquote) {
            color: inherit;
            margin-inline: 0;
        }
    }

    .text-empty {
        margin: auto 0;
        text-align: center;
    }

    .custom-text {
        font-size: 14px;
        line-height: 1.6;
        overflow-y: auto;

        :global(*) {
            box-sizing: border-box;
        }

        // 段落
        :global(p) {
            margin-bottom: 1rem;
        }

        // 标题
        :global(h1),
        :global(h2),
        :global(h3),
        :global(h4),
        :global(h5),
        :global(h6) {
            margin-top: 1.5rem;
            margin-bottom: 0.5rem;
            font-weight: bold;
        }

        // 无序列表
        :global(ul) {
            list-style-type: disc;
            padding-left: 1.5rem;
            margin-bottom: 1rem;
        }

        // 有序列表
        :global(ol) {
            list-style-type: decimal;
            padding-left: 1.5rem;
            margin-bottom: 1rem;
        }

        // 列表项
        :global(li) {
            margin-bottom: 0.5rem;
        }

        // 强调
        :global(strong),
        :global(b) {
            font-weight: bold;
        }

        :global(em),
        :global(i) {
            font-style: italic;
        }

        // 行内代码
        :global(code) {
            background-color: #f1f1f1;
            padding: 0.2em 0.4em;
            border-radius: 3px;
            font-family: monospace;
            white-space: pre-wrap;
        }

        // 代码块
        :global(pre) {
            background-color: #f8f8f8;
            padding: 1rem;
            overflow-x: auto;
            border-radius: 6px;
            margin-bottom: 1rem;
            font-family: monospace;
            white-space: pre-wrap;
            word-break: break-word;
        }

        // 引用块
        :global(blockquote) {
            border-left: 4px solid var(--b3-theme-primary);
            padding-left: 1rem;
            color: rgb(62, 59, 59);
            margin-bottom: 1rem;
            font-style: italic;
        }

        // 表格
        :global(table) {
            border-collapse: collapse;
            width: 100%;
            margin-bottom: 1rem;
        }

        :global(th),
        :global(td) {
            border: 1px solid #ddd;
            padding: 0.5rem;
        }

        :global(th) {
            background-color: #f5f5f5;
        }

        // 链接
        :global(a) {
            color: var(--b3-theme-primary);
            text-decoration: underline;
        }

        // 图片
        :global(img) {
            max-width: 100%;
            height: auto;
            display: block;
            margin: 0 auto 1rem;
        }

        // 水平线
        :global(hr) {
            border: none;
            border-top: 1px solid #eee;
            margin: 1.5rem 0;
        }

        // 加粗字体颜色
        :global(mark) {
            background-color: yellow;
            color: black;
        }
    }
</style>
