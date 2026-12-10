<script lang="ts">
    import { lsNotebooks, requestChecked, SiyuanApiError } from "@/api";
    import { onMount } from "svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    import { openDocs } from "@/components/tools/openDocs";

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const isMobilePlacement = $derived(placement === "mobile");

    const parsed = $derived(JSON.parse(contentTypeJson));
    const sqlTitle = $derived(parsed.data?.sqlTitle || "SQL 查询结果");
    const sqlInput = $derived(parsed.data?.sqlInput || "");
    const columnOrder = $derived(
        parsed.data?.columnOrder
            ?.replace(/，/g, ",")
            .split(",")
            .map((s) => s.trim()) || [],
    );

    let filteredData: any[] = $state([]);
    let notebooksList: any[] = [];
    let sqlStatus = $state<"idle" | "empty_config" | "success_empty" | "success" | "error">("idle");
    let sqlStatusMessage = $state("");
    const emptyResultTitle = $derived(isMobilePlacement ? "查询成功，暂无匹配结果" : "查询成功，但没有结果");

    const hiddenFields = $derived(
        parsed.data?.hiddenFields
            ?.replace(/，/g, ",")
            .split(",")
            .map((s) => s.trim()) || [],
    );

    const fieldNameMap = {
        id: "内容块ID",
        parent_id: "上级块ID",
        root_id: "顶层块ID",
        box: "笔记本",
        path: "文档路径（机器）",
        hpath: "文档路径",
        name: "内容块名称",
        alias: "内容块别名",
        memo: "内容块备注",
        tag: "标签",
        content: "内容",
        fcontent: "首子块内容",
        markdown: "Markdown内容",
        length: "文本长度",
        type: "类型",
        subtype: "子类型",
        ial: "内联属性",
        sort: "排序权重",
        created: "创建时间",
        updated: "更新时间",
    };

    const typeMap = {
        audio: "音频",
        av: "属性表",
        b: "引述",
        c: "代码",
        d: "文档",
        h: "标题",
        html: "HTML",
        i: "列表项",
        iframe: "iframe",
        l: "列表",
        m: "公式",
        p: "段落",
        query_embed: "嵌入",
        s: "超级",
        t: "表格",
        tb: "分割线",
        video: "视频",
        widget: "挂件",
    };

    function processItem(item: any) {
        const notebookName =
            notebooksList.find((n) => n.id === item.box)?.name || item.box;

        const [visiblePart] = Object.entries(item).reduce(
            ([vis, hid], [key, value]) => {
                if (hiddenFields.includes(key)) {
                    hid[key] = value;
                    return [vis, hid];
                }

                if (key === "box") {
                    vis[key] = notebookName;
                } else {
                    vis[key] = value;
                }
                return [vis, hid];
            },
            [{}, {}] as [Record<string, any>, Record<string, any>],
        );

        return Object.entries(visiblePart).reduce(
            (acc, [key, value]) => {
                const chineseKey = fieldNameMap[key] || key;
                const formattedValue =
                    key === "created" || key === "updated"
                        ? formatTimestamp(value as string)
                        : value;

                acc[chineseKey] =
                    key === "type"
                        ? typeMap[value as string] || value
                        : formattedValue;
                return acc;
            },
            {} as Record<string, any>,
        );
    }

    async function runSql() {
        const statement = String(sqlInput || "").trim();
        if (!statement) {
            filteredData = [];
            sqlStatus = "empty_config";
            sqlStatusMessage = "这是用户自定义 SQL 组件，需要在组件设置中填写 SQL 语句；请自行确认 SQL 范围和性能影响。";
            return;
        }
        try {
            const result = await requestChecked("/api/query/sql", { stmt: statement });
            if (result != null && !Array.isArray(result)) {
                filteredData = [];
                sqlStatus = "error";
                sqlStatusMessage = "思源内核返回的结果格式异常。";
                return;
            }
            filteredData = result?.map(processItem) ?? [];
            sqlStatus = filteredData.length > 0 ? "success" : "success_empty";
            sqlStatusMessage = !isMobilePlacement && sqlStatus === "success_empty" ? "查询成功，但没有结果。" : "";
        } catch (error) {
            filteredData = [];
            sqlStatus = "error";
            const kernelMessage = error instanceof SiyuanApiError && typeof error.siyuanMsg === "string" ? error.siyuanMsg : "";
            const summary = kernelMessage.replaceAll(statement, "…").split(/\r?\n/, 1)[0].trim().slice(0, 160);
            sqlStatusMessage = summary || "请检查 SQL 语句和思源内核连接。";
        }
    }

    async function getNotebooks() {
        try {
            const result = await lsNotebooks();
            notebooksList = result.notebooks || [];
        } catch {
            notebooksList = [];
        }
    }

    function formatTimestamp(ts: string): string {
        if (!ts || ts.length !== 14) return ts;

        const year = ts.substring(0, 4);
        const month = ts.substring(4, 6);
        const day = ts.substring(6, 8);
        const hour = ts.substring(8, 10);
        const minute = ts.substring(10, 12);
        const second = ts.substring(12, 14);

        return `${year}年${month}月${day}日 ${hour}:${minute}:${second}`;
    }

    function openDocument(id: string) {
        openDocs(plugin, id, 0);
    }

    function getSortedColumns(item: Record<string, any>) {
        const allKeys = Object.keys(item);
        const orderedKeys = columnOrder
            .map((k) => fieldNameMap[k] || k)
            .filter((k) => !hiddenFields.includes(k) && allKeys.includes(k));
        const remainingKeys = allKeys.filter(
            (k) => !orderedKeys.includes(k) && !hiddenFields.includes(k),
        );

        return [...orderedKeys, ...remainingKeys];
    }

    function keepHorizontalTableScroll(node: HTMLDivElement) {
        if (!isMobilePlacement) return;
        const controller = new AbortController();
        const options = { passive: true, signal: controller.signal };
        let origin: Touch | undefined;
        node.addEventListener("touchstart", (event) => {
            origin = event.touches.length === 1 && node.scrollWidth > node.clientWidth ? event.touches[0] : undefined;
        }, options);
        node.addEventListener("touchmove", (event) => {
            if (!origin || event.touches.length !== 1) return;
            const touch = event.touches[0];
            if (Math.abs(touch.clientX - origin.clientX) > Math.abs(touch.clientY - origin.clientY)) {
                event.stopPropagation();
            }
        }, options);
        return { destroy: () => controller.abort() };
    }

    onMount(() => {
        void (async () => {
            await getNotebooks();
            runSql();
        })();
    });
</script>

<div class="content-display" class:mobile-sql={isMobilePlacement} data-widget-part="root">
    <WidgetSemanticTitle
        widgetType="sql"
        configuredTitle={sqlTitle}
        semanticLabel="SQL 查询"
        fallbackIcon="iconGraph"
        compact={isMobilePlacement}
        summary={isMobilePlacement ? `${filteredData.length} 条` : undefined}
    />
    <div class="sql-display-content" data-widget-part="body" use:keepHorizontalTableScroll>
        {#if filteredData.length > 0}
            <table class="sql-table">
                <thead>
                    <tr>
                        {#if filteredData[0]}
                            {#each getSortedColumns(filteredData[0]) as key}
                                <th scope="col" title={isMobilePlacement ? undefined : key}>{key}</th>
                            {/each}
                        {/if}
                    </tr>
                </thead>
                <tbody>
                    {#each filteredData as row}
                        <tr>
                            {#each getSortedColumns(row) as key}
                                {#if isMobilePlacement && key === "文档路径"}
                                    <td class="sql-path-cell">
                                        <button type="button" class="sql-path-button" title={String(row[key] || "-")} onclick={() => openDocument(row["内容块ID"])}>
                                            {row[key] || "-"}
                                        </button>
                                    </td>
                                {:else if key === "文档路径"}
                                    <td class="clickable-path">
                                        <button type="button" class="desktop-path-button" title={String(row[key] ?? "-")} onclick={() => openDocument(row["内容块ID"])}>
                                            {row[key] ?? "-"}
                                        </button>
                                    </td>
                                {:else}
                                    <td class:sql-number={!isMobilePlacement && typeof row[key] === "number"} title={isMobilePlacement ? undefined : String(row[key] ?? "-")}>
                                        {isMobilePlacement ? row[key] || "-" : row[key] ?? "-"}
                                    </td>
                                {/if}
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
        {:else}
            <div class="sql-empty-state" class:error={sqlStatus === "error"} role={sqlStatus === "error" ? "alert" : undefined}>
                <strong>{sqlStatus === "empty_config" ? "未配置 SQL 查询" : sqlStatus === "success_empty" ? emptyResultTitle : sqlStatus === "error" ? "SQL 查询失败" : "暂无结果"}</strong>
                {#if sqlStatusMessage}
                    <span class="sql-status-detail">{sqlStatusMessage}</span>
                {/if}
            </div>
        {/if}
    </div>
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;
        padding: 1rem;
        box-sizing: border-box;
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

        .sql-display-content {
            width: 100%;
            flex: 1 1 auto;
            min-height: 0;
            overflow: auto;
            overscroll-behavior: contain;
            touch-action: pan-x pan-y;

            .sql-table {
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
                border-radius: 8px;
                overflow: hidden;
                table-layout: fixed;

                th,
                td {
                    padding: 8px 12px;
                    border: 1px solid var(--b3-border-color);
                    max-width: 300px;
                    white-space: nowrap;
                    user-select: text;
                }

                th {
                    position: sticky;
                    text-align: center;
                    top: 0;
                    z-index: 1;
                    font-weight: 600;
                    text-transform: capitalize;
                    color: var(--b3-theme-primary);
                    border-bottom: 2px solid var(--b3-border-color);
                }

                td {
                    text-align: left;
                    transition: background-color 0.2s;
                    overflow: auto;
                }

                tr:last-child td {
                    border-bottom: none;
                }

                .clickable-path {
                    color: var(--b3-theme-primary);
                    text-decoration: underline;

                    &:hover {
                        color: var(--b3-list-hover);
                        cursor: pointer;
                    }
                }

                .desktop-path-button {
                    display: block;
                    width: 100%;
                    padding: 0;
                    border: 0;
                    background: none;
                    color: inherit;
                    font: inherit;
                    text-align: start;
                    text-decoration: underline;
                    cursor: pointer;
                }
            }

            .sql-empty-state {
                text-align: center;
                color: var(--b3-theme-secondary);
                padding: 1.5rem;
                min-height: 120px;
                border: 1px dashed var(--b3-border-color);
                border-radius: 8px;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 6px;

                strong {
                    color: var(--b3-theme-on-surface);
                }

                &.error strong {
                    color: #d14343;
                }

                .sql-status-detail {
                    font-size: 12px;
                    line-height: 1.4;
                    max-width: 280px;
                }
            }
        }
    }
    .content-display:not(.mobile-sql):has(.sql-empty-state) {
        padding: 10px;

        .sql-empty-state {
            box-sizing: border-box;
            min-height: 100%;
            padding: 6px 8px;
            gap: 4px;
            border: 0;
            overflow-wrap: anywhere;

            strong { line-height: 1.2; }
        }

        .sql-status-detail {
            color: color-mix(in srgb, var(--b3-theme-on-surface, CanvasText) 48%, var(--b3-theme-on-background, CanvasText));
            line-height: 1.3;
        }
    }

    .mobile-sql .sql-display-content {
        --hp-mobile-sql-accent: color-mix(in srgb, var(--b3-theme-primary) 58%, var(--b3-theme-on-background));

        .sql-table {
            th,
            td {
                max-width: 220px;
                padding: 6px 10px;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            th,
            .sql-path-button {
                color: var(--hp-mobile-sql-accent);
            }

            .sql-path-cell {
                padding: 0;
            }

            .sql-path-button {
                display: block;
                width: 100%;
                min-width: 44px;
                min-height: 44px;
                padding: 0 10px;
                overflow: hidden;
                border: 0;
                background: transparent;
                font: inherit;
                text-align: start;
                text-decoration: underline;
                text-overflow: ellipsis;
                white-space: nowrap;
                cursor: pointer;

                &:active {
                    background: var(--b3-list-hover);
                }
            }
        }

        .sql-empty-state {
            color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background));

            &.error {
                border-color: color-mix(in srgb, var(--b3-theme-error) 28%, var(--b3-border-color));
                background: color-mix(in srgb, var(--b3-theme-error) 6%, transparent);

                strong {
                    color: var(--hp-mobile-note-overdue, var(--b3-theme-error));
                }
            }

            .sql-status-detail {
                color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background));
                overflow-wrap: anywhere;
            }
        }
    }
</style>
