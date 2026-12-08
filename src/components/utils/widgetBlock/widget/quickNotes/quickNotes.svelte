<script lang="ts">
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import DOMPurify from "dompurify";
    import { mdToHtml } from "@/components/tools/mdToHtml";
    import { selectByIdsBatched } from "@/components/tools/siyuanSqlPaging";
    import { getChildBlocks, deleteBlock } from "@/api";
    import { loadHomepageSharedCapabilityConfig } from "@/homepage/configLoader";
    import { writeTextToClipboard } from "@/libs/clipboard";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage" }: Props = $props();
    const isMobilePlacement = $derived(placement === "mobile");
    const parsed = $derived(JSON.parse(contentTypeJson));

    const quickNotesTitle = $derived(parsed.data?.quickNotesTitle || "快速笔记");
    const quickNotesSort = $derived(parsed.data?.quickNotesSort || "DOC_ASC");

    let quickNotesEnabled = $state<boolean | undefined>(undefined);
    let quickNotesPosition: string | undefined;
    let quickNotesConfigLoadState = $state<"loading" | "ready" | "error">("loading");

    const SIYUAN_NODE_ID_RE = /^\d{14}-[a-z0-9]{7}$/;
    function isValidSiyuanNodeId(value) {
        return typeof value === "string" && SIYUAN_NODE_ID_RE.test(value);
    }

    let quickNotesList = $state([]);
    const QUICK_NOTE_TIMESTAMP_PATTERN = /(?:🕒[ \t]*)?\b\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?\b/g;

    function renderQuickNoteHtml(markdown: string): string {
        const sanitizedNote = DOMPurify.sanitize(mdToHtml(markdown), { RETURN_DOM: true });
        const noteTextWalker = document.createTreeWalker(sanitizedNote, NodeFilter.SHOW_TEXT);
        let nextNoteTextNode = noteTextWalker.nextNode();
        while (nextNoteTextNode) {
            const noteTextNode = nextNoteTextNode as Text;
            nextNoteTextNode = noteTextWalker.nextNode();
            const noteText = noteTextNode.textContent ?? "";
            const timestamps = [...noteText.matchAll(QUICK_NOTE_TIMESTAMP_PATTERN)];
            if (!timestamps.length) continue;

            const formattedNoteText = document.createDocumentFragment();
            let previousTimestampEnd = 0;
            for (const timestamp of timestamps) {
                const timestampStart = timestamp.index ?? 0;
                formattedNoteText.append(noteText.slice(previousTimestampEnd, timestampStart));
                const timestampElement = document.createElement("span");
                timestampElement.className = "note-timestamp";
                timestampElement.textContent = timestamp[0];
                formattedNoteText.append(timestampElement);
                previousTimestampEnd = timestampStart + timestamp[0].length;
            }
            formattedNoteText.append(noteText.slice(previousTimestampEnd));
            noteTextNode.replaceWith(formattedNoteText);
        }
        return sanitizedNote.innerHTML.trimEnd();
    }

    onMount(async () => {
        try {
            const homepageSettingConfig = await loadHomepageSharedCapabilityConfig(plugin);
            quickNotesEnabled = homepageSettingConfig.quickNotesEnabled === true;
            quickNotesPosition = typeof homepageSettingConfig.quickNotesPosition === "string"
                ? homepageSettingConfig.quickNotesPosition
                : undefined;
            quickNotesConfigLoadState = "ready";
        } catch (error) {
            quickNotesConfigLoadState = "error";
            console.warn("[QuickNotes] 读取快速笔记配置失败", error);
            return;
        }
        if (!quickNotesEnabled || !isValidSiyuanNodeId(quickNotesPosition)) {
            quickNotesList = [];
            return;
        }
        try {
            await getQuickNotes();
        } catch (error) {
            console.warn("[QuickNotes] 读取快速笔记内容失败", error);
        }
    });

    async function getQuickNotes() {
        if (!isValidSiyuanNodeId(quickNotesPosition)) {
            quickNotesList = [];
            return;
        }
        const quickNotes = await getChildBlocks(quickNotesPosition);

        if (!quickNotes || !Array.isArray(quickNotes)) {
            quickNotesList = [];
            return;
        }

        quickNotesList = quickNotes
            .filter((note) => note.markdown && note.markdown.trim() !== "")
            .map((note) => ({
                ...note,
                htmlContent: renderQuickNoteHtml(note.markdown),
                created: "",
                updated: "",
            }));

        if (quickNotesSort === "UPD" && quickNotesList.length > 0) {
            const result = await selectByIdsBatched(
                quickNotesList.map((note) => note.id),
                (escapedIds) => `SELECT id, updated FROM blocks WHERE id IN (${escapedIds})`,
                64,
            );

            const updatedMap = {};
            result.forEach((row) => {
                updatedMap[row.id] = row.updated;
            });

            quickNotesList = quickNotesList.map((note) => ({
                ...note,
                updated: updatedMap[note.id] || note.updated || "",
            }));

            quickNotesList.sort((a, b) => b.updated.localeCompare(a.updated));
        } else if (quickNotesSort === "CRE" && quickNotesList.length > 0) {
            const result = await selectByIdsBatched(
                quickNotesList.map((note) => note.id),
                (escapedIds) => `SELECT id, created FROM blocks WHERE id IN (${escapedIds})`,
                64,
            );

            const createdMap = {};
            result.forEach((row) => {
                createdMap[row.id] = row.created;
            });

            quickNotesList = quickNotesList.map((note) => ({
                ...note,
                created: createdMap[note.id] || note.created || "",
            }));

            quickNotesList.sort((a, b) => b.created.localeCompare(a.created));
        } else if (quickNotesSort === "DOC_INV") {
            quickNotesList.reverse();
        }
    }

    async function handleDelete(noteId: string) {
        try {
            await deleteBlock(noteId);
            await getQuickNotes();
        } catch (e) {
            console.error("删除失败:", e);
        }
    }

    async function handleCopy(content: string): Promise<void> {
        try {
            await writeTextToClipboard(content);
            showMessage("复制成功");
        } catch (error) {
            console.warn("[QuickNotes] copy failed", error);
            showMessage("复制失败");
        }
    }
</script>

<div class="content-display" class:mobile-notes={isMobilePlacement} data-widget-part="root">
    <WidgetSemanticTitle
        widgetType="quick-notes"
        configuredTitle={quickNotesTitle}
        semanticLabel="快速笔记"
        fallbackIcon="iconEdit"
        compact={isMobilePlacement}
        summary={isMobilePlacement ? quickNotesList.length : undefined}
    />
    <div class="quick-notes-content-container" data-widget-part="body">
        {#if quickNotesConfigLoadState === "loading"}
            <p class="empty-tip" data-widget-part="empty">正在读取快速笔记设置…</p>
        {:else if quickNotesConfigLoadState === "error"}
            <p class="empty-tip" data-widget-part="empty">快速笔记设置暂时无法读取</p>
        {:else if !quickNotesEnabled}
            <p data-widget-part="empty">当前未开启快速笔记功能，请到主页设置中开启。</p>
        {:else if quickNotesList.length === 0}
            <p class="empty-tip" data-widget-part="empty">暂无快速笔记，点击添加按钮开始记录</p>
        {:else}
            <div class="notes-grid" data-widget-part="list">
                {#each quickNotesList as note}
                    <div class="note-card" data-widget-part="item">
                        <button
                            type="button"
                            class="delete-btn"
                            data-widget-part="actions"
                            title="删除该条笔记"
                            onclick={() => handleDelete(note.id)}
                        >
                            {#if isMobilePlacement}<SiyuanIcon name="delete" size={17} />{:else}×{/if}
                        </button>
                        <button
                            type="button"
                            class="copy-btn"
                            data-widget-part="actions"
                            title="复制笔记"
                            onclick={() => void handleCopy(note.content)}
                        >
                            {#if isMobilePlacement}<SiyuanIcon name="iconCopy" size={17} />{:else}C{/if}
                        </button>
                        <div class="note-content" data-widget-part="primary">
                            {@html note.htmlContent}
                        </div>
                    </div>
                {/each}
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
        padding: 12px;
        box-sizing: border-box;
        border-radius: 12px;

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

        .quick-notes-content-container {
            flex: 1 1 auto;
            width: 100%;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior-y: contain;
            touch-action: pan-y;
            -webkit-overflow-scrolling: touch;

            .empty-tip {
                text-align: center;
                padding: 1rem;
            }

            .notes-grid {
                display: flex;
                flex-direction: column;
                gap: 8px;

                .note-card {
                    background-color: var(--b3-theme-background);
                    border: 1px solid var(--b3-border-color);
                    border-radius: 8px;
                    padding: 8px;
                    position: relative;
                    height: fit-content;

                    &:hover .delete-btn,
                    &:hover .copy-btn {
                        opacity: 1;
                    }

                    .note-content {
                        color: var(--b3-theme-on-surface);
                        font-size: 14px;
                        line-height: 1.5;
                        white-space: pre-wrap;
                        word-break: normal;
                        overflow-wrap: anywhere;
                        user-select: text;
                        -webkit-user-select: text;
                        -moz-user-select: text;

                        &::before {
                            content: "";
                            float: inline-end;
                            width: 46px;
                            height: 1lh;
                        }

                        :global(p:first-child) { margin-block-start: 0; }
                        :global(p:last-child) { margin-block-end: 0; }

                        :global(.note-timestamp) {
                            display: inline-block;
                            max-width: 100%;
                            overflow: hidden;
                            font-size: min(1em, 13px);
                            text-overflow: ellipsis;
                            white-space: nowrap;
                            vertical-align: bottom;
                        }
                    }

                    .delete-btn,
                    .copy-btn {
                        position: absolute;
                        top: 4px;
                        right: 4px;
                        width: 20px;
                        height: 20px;
                        border: none;
                        background: var(--b3-theme-error);
                        color: white;
                        border-radius: 50%;
                        cursor: pointer;
                        opacity: 0.7;
                        transition: opacity 0.2s;
                        font-size: 18px;
                        line-height: 1;
                        opacity: 0;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    .copy-btn {
                        right: 30px;
                        background: var(--b3-theme-primary);
                        font-size: 15px;
                    }
                }
            }
        }
    }

    .mobile-notes .quick-notes-content-container .notes-grid .note-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 44px 44px;
        align-items: start;
        gap: 4px;

        .note-content {
            grid-area: 1 / 1;
            min-width: 0;

            &::before {
                content: none;
            }

            :global(.note-timestamp) {
                color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            }
        }

        .copy-btn,
        .delete-btn {
            position: static;
            width: 44px;
            height: 44px;
            opacity: 1;
            background: var(--b3-theme-surface);
            border: 1px solid var(--b3-border-color);
            border-radius: 8px;
            color: var(--b3-theme-on-surface);
        }

        .copy-btn {
            grid-area: 1 / 2;
        }

        .delete-btn {
            grid-area: 1 / 3;
            color: var(--b3-theme-error);
        }
    }

    :global(.widget-block[data-widget-presentation-scope="full"]) .content-display[data-widget-part="root"] .note-card[data-widget-part="item"] .note-content[data-widget-part="primary"] {
        padding-inline-end: 0;
    }
</style>
