<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import { getBlockInfo } from "@/api";
    import { writeQuickNote } from "@/features/quick-note/quick-note-write-service";
    import { fitMobileDialogViewport } from "@/libs/mobileDialogPortal";
    const { t: widgetMessage } = useI18n();

    interface Props {
        quickNotesPosition: string;
        quickNotesTimestampEnabled: boolean;
        quickNotesAddPosition: string;
        close: () => void;
    }

    let {
        quickNotesPosition,
        quickNotesTimestampEnabled,
        quickNotesAddPosition,
        close
    }: Props = $props();

    let quickNotesContent = $state("");
    let submitting = $state(false);
    let root: HTMLDivElement;
    let mobile = $state(false);
    let targetTitle = $state("");
    const targetId = $derived(quickNotesPosition.trim());
    const targetLabel = $derived(targetTitle || (targetId ? `…${targetId.slice(-7)}` : widgetMessage("widget.tasks.noTargetSelected")));

    onMount(() => {
        if (!root.closest(".siyuan-homepage-mobile-overlay-layer")) return;
        mobile = true;
        if (!targetId) return;
        void getBlockInfo(targetId).then((info) => {
            if (root.isConnected && typeof info?.rootTitle === "string") targetTitle = info.rootTitle.trim();
        }).catch(() => {});
    });

    async function addQuickNote() {
        if (submitting) return;
        if (quickNotesContent === "") {
            showMessage(widgetMessage("widget.tasks.enterSomeText"));
            return;
        }

        submitting = true;
        let shouldClose = false;
        try {
            const result = await writeQuickNote({
                content: quickNotesContent,
                source: "local",
                options: {
                    quickNotesPosition,
                    quickNotesTimestampEnabled,
                    quickNotesAddPosition,
                },
            });
            showMessage(result.message);
            shouldClose = result.ok;
        } finally {
            submitting = false;
        }

        if (shouldClose) close();
    }
</script>

<div class="content-display" class:mobile bind:this={root} use:fitMobileDialogViewport>
    {#if mobile}
        <div class="target-info">
            <span class="target-title" title={targetTitle || targetId}>{widgetMessage("widget.tasks.writeTo")}{targetLabel}</span>
            <span>{quickNotesAddPosition === "top" ? widgetMessage("widget.tasks.insertAtTop") : widgetMessage("widget.tasks.appendAtBottom")} · {quickNotesTimestampEnabled ? widgetMessage("widget.tasks.withTimestamp") : widgetMessage("widget.tasks.noTimestamp")}</span>
        </div>
    {/if}
    <textarea
        name="content"
        aria-label={widgetMessage("widget.tasks.quickNoteText")}
        placeholder={widgetMessage("widget.tasks.enterYourNote")}
        bind:value={quickNotesContent}
    ></textarea>
    <div class="button-group">
        {#if mobile}<span class="character-count">{quickNotesContent.trim().length} {widgetMessage("widget.tasks.characters")}</span>{/if}
        <button type="button" onclick={close} disabled={submitting}>{widgetMessage("common.cancel")}</button>
        <button type="button" class="primary" onclick={addQuickNote} disabled={submitting} aria-busy={submitting}>
            {submitting ? widgetMessage("widget.tasks.adding") : widgetMessage("widget.tasks.add")}
        </button>
    </div>
</div>

<style lang="scss">
    .content-display {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        box-sizing: border-box;

        textarea {
            flex: 1 1 auto;
            width: 100%;
            min-width: 0;
            min-height: 180px;
            font-size: 16px;
            line-height: 1.6;
            font-family: inherit;
            background-color: var(--b3-theme-background);
            color: var(--b3-theme-on-background);
            border: 1px solid var(--b3-border-color);
            border-radius: 10px;
            padding: 1rem;
            box-sizing: border-box;
            resize: none;

            &:focus-visible {
                border-color: var(--b3-theme-primary);
                outline: 2px solid color-mix(in srgb, var(--b3-theme-primary) 24%, transparent);
                outline-offset: 0;
            }
        }

        .button-group {
            display: flex;
            justify-content: flex-end;
            gap: 0.5rem;

            button {
                min-width: 88px;
                min-height: 44px;
                padding: 0.625rem 1rem;
                font-size: 14px;
                font-weight: 600;
                border-radius: 8px;
                background-color: var(--b3-theme-background);
                color: var(--b3-theme-on-background);
                border: 1px solid var(--b3-border-color);
                cursor: pointer;
                touch-action: manipulation;

                &:disabled {
                    cursor: wait;
                    opacity: 0.58;
                }

                &:hover:not(:disabled),
                &:active:not(:disabled) {
                    background-color: var(--b3-list-hover);
                }

                &.primary {
                    border-color: var(--b3-theme-primary);
                    background-color: var(--b3-theme-primary);
                    color: var(--b3-theme-on-primary);
                }
            }
        }
    }

    @media (max-width: 600px) {
        .content-display {
            height: 100%;
            padding: 1rem 1rem max(1rem, env(safe-area-inset-bottom));

            textarea {
                flex: 1 1 auto;
                height: auto;
                min-height: 180px;
            }

            .button-group {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));

                button {
                    width: 100%;
                    min-width: 0;
                }
            }
        }
    }

    .content-display.mobile {
        gap: 12px;
        padding: 12px 12px max(12px, env(safe-area-inset-bottom));
        overflow: auto;

        .target-info {
            display: grid;
            flex: 0 0 auto;
            gap: 3px;
            padding: 8px 12px;
            border-radius: 8px;
            background: var(--b3-theme-surface);
            color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            font-size: 12px;
        }

        .target-title {
            overflow: hidden;
            color: var(--b3-theme-on-background);
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        textarea {
            min-height: 120px;
            height: auto;
            background: var(--b3-theme-surface);

            &:focus {
                border-color: var(--b3-theme-primary);
            }
        }

        .button-group {
            display: grid;
            flex: 0 0 auto;
            grid-template-columns: auto repeat(2, minmax(0, 1fr));
            align-items: center;

            button {
                width: 100%;
                min-width: 0;
                background: var(--b3-theme-surface);
            }

            button.primary {
                background: var(--b3-theme-primary);
            }
        }

        .character-count {
            color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            font-size: 12px;
            white-space: nowrap;
        }
    }
</style>
