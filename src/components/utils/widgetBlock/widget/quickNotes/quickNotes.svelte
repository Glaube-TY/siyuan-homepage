<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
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
    const { t: widgetMessage } = useI18n();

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
            .map((note) => {
                const footer = isMobilePlacement
                    ? /(?:^|\s)🕒[ \t]*(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?)\s*$/.exec(note.markdown)
                    : null;
                return {
                    ...note,
                    htmlContent: renderQuickNoteHtml(footer ? note.markdown.slice(0, footer.index).trimEnd() : note.markdown),
                    timestamp: footer?.[1],
                    created: "",
                    updated: "",
                };
            });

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
            showMessage(widgetMessage("widget.tasks.copied"));
        } catch (error) {
            console.warn("[QuickNotes] copy failed", error);
            showMessage(widgetMessage("widget.tasks.couldNotCopy"));
        }
    }
</script>

{#snippet quickNotesHeader()}
    <WidgetSemanticTitle
        widgetType="quick-notes"
        configuredTitle={quickNotesTitle}
        semanticLabel={widgetMessage("command.quickNotes")}
        fallbackIcon="iconEdit"
        compact={isMobilePlacement}
        summary={isMobilePlacement ? quickNotesList.length : undefined}
    />
    {#if !isMobilePlacement && quickNotesEnabled}
        <button class="quick-notes-add" type="button" title={widgetMessage("widget.tasks.addQuickNote")} aria-label={widgetMessage("widget.tasks.addQuickNote")} onclick={() => void plugin?.openQuickNotesDialog?.()}>
            <SiyuanIcon name="create" size={15} />
        </button>
    {/if}
{/snippet}

<div class="content-display" class:mobile-notes={isMobilePlacement} data-widget-part="root">
    {#if placement === "homepage"}
        <div class="quick-notes-topbar" data-widget-part="header">
            {@render quickNotesHeader()}
        </div>
    {:else}
        {@render quickNotesHeader()}
    {/if}
    <div class="quick-notes-content-container" data-widget-part="body">
        {#if quickNotesConfigLoadState === "loading"}
            <p class="empty-tip" data-widget-part="empty">{widgetMessage("widget.tasks.loadingQuickNoteSettings")}</p>
        {:else if quickNotesConfigLoadState === "error"}
            <p class="empty-tip" data-widget-part="empty">{widgetMessage("widget.tasks.quickNoteSettingsAreTemporarilyUnavailable")}</p>
        {:else if !quickNotesEnabled}
            <p data-widget-part="empty">{widgetMessage("widget.tasks.enableQuickNotesInHomepageSettings")}</p>
        {:else if quickNotesList.length === 0}
            <p class="empty-tip" data-widget-part="empty">{widgetMessage("widget.tasks.noQuickNotesYetSelectAddToCreate")}</p>
        {:else}
            <div class="notes-grid" data-widget-part="list">
                {#each quickNotesList as note}
                    <div class="note-card" data-widget-part="item">
                        {#snippet deleteNoteButton()}
                            <button
                                type="button"
                                class="delete-btn"
                                data-widget-part="actions"
                                title={widgetMessage("widget.tasks.deleteThisNote")}
                                aria-label={widgetMessage("widget.tasks.deleteThisNote")}
                                onclick={() => handleDelete(note.id)}
                            >
                                <SiyuanIcon name="delete" size={isMobilePlacement ? 17 : 14} />
                            </button>
                        {/snippet}
                        {#snippet copyNoteButton()}
                            <button
                                type="button"
                                class="copy-btn"
                                data-widget-part="actions"
                                title={widgetMessage("widget.tasks.copyNote")}
                                aria-label={widgetMessage("widget.tasks.copyNote")}
                                onclick={() => void handleCopy(note.content)}
                            >
                                <SiyuanIcon name="iconCopy" size={isMobilePlacement ? 17 : 14} />
                            </button>
                        {/snippet}
                        {#snippet noteBody()}
                            <div class="note-content" data-widget-part="primary">
                                {@html note.htmlContent}
                            </div>
                        {/snippet}
                        {#if isMobilePlacement}
                            {@render noteBody()}
                            <div class="note-footer">
                                <span class="note-time" data-widget-part="meta">{note.timestamp ?? ""}</span>
                                {@render copyNoteButton()}
                                {@render deleteNoteButton()}
                            </div>
                        {:else}
                            {@render noteBody()}
                            <div class="note-actions">
                                {@render copyNoteButton()}
                                {@render deleteNoteButton()}
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
        {/if}
    </div>
</div>

<style lang="scss">
    .quick-notes-add { display: none; }
    .note-actions { display: contents; }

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
        min-width: 0;
        padding: 10px 12px 6px;
        border: 0;
        border-radius: 10px;
        background: var(--hp-mobile-note-surface, var(--b3-theme-surface));

        .note-content {
            min-width: 0;
            color: var(--b3-theme-on-background);
            line-height: 1.55;

            &::before {
                content: none;
            }

            :global(a[href]) {
                display: inline-block;
                max-width: 100%;
                min-height: 28px;
                padding: 3px 4px;
                box-sizing: border-box;
                line-height: 1.55;
                overflow-wrap: anywhere;
                color: var(--b3-theme-on-background);
                text-decoration: underline;
            }

            :global(img) {
                max-width: 100%;
                height: auto;
            }
        }

        .note-footer {
            display: flex;
            align-items: center;
            margin-top: 6px;
            padding-top: 2px;
        }

        .note-time {
            flex: 1;
            min-width: 0;
            overflow-wrap: anywhere;
            color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background));
            font-size: 12px;
            font-variant-numeric: tabular-nums;
        }

        .copy-btn,
        .delete-btn {
            position: static;
            flex: 0 0 44px;
            width: 44px;
            height: 44px;
            opacity: 1;
            background: transparent;
            border: 0;
            border-radius: 8px;
            color: var(--b3-theme-on-background);

            &:active {
                background: var(--b3-list-hover);
            }
        }

        .delete-btn {
            color: var(--hp-mobile-note-overdue, var(--b3-theme-error));
        }
    }

    :global(.widget-block[data-widget-presentation-scope="full"]) .content-display[data-widget-part="root"] .note-card[data-widget-part="item"] .note-content[data-widget-part="primary"] {
        padding-inline-end: 0;
    }
</style>
