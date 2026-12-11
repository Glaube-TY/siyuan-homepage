<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, tick, onDestroy } from "svelte";
    import Quill from "quill";
    import "quill/dist/quill.snow.css";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import type { WidgetRuntimeContext } from "../../widgetMountRegistry";
    import { resolveWidgetRuntimeInstanceId } from "../../utils/widgetRuntimeIdentity";
    import { loadWidgetInstanceConfig, saveWidgetInstanceConfig } from "@/homepage/deviceView/widgetInstanceRepository";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import { resolveStikynotStylePreset } from "./stikynotPresets";
    import { stikynotToolbarLabel, trackStikynotPalette } from "./stikynotToolbar";
    import WidgetSemanticTitle from "@/homepage/theme/widgetPresentation/components/WidgetSemanticTitle.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        runtimeContext?: WidgetRuntimeContext;
    }

    let { plugin, contentTypeJson = "{}", runtimeContext = {} }: Props = $props();

    const parsedContent = $derived(JSON.parse(contentTypeJson));
    const stikynotStyle = $derived(parsedContent.data?.stikynotStyle || "default");
    const backgroundPreset = $derived(resolveStikynotStylePreset(stikynotStyle));
    const backgroundImage = $derived(backgroundPreset.image
        ? `/plugins/siyuan-homepage/asset/stikynotimg/${backgroundPreset.image}`
        : "");
    const customColor = $derived(backgroundPreset.color || "");
    const isMobile = $derived(Boolean(
        plugin?.isMobile
        || runtimeContext.placement === "mobile"
        || runtimeContext.deviceViewContext?.surface === "mobile-homepage"
    ));
    const isDesktopHomepage = $derived(!isMobile && runtimeContext.placement === "homepage");

    let editor: any;
    let editorContainer: HTMLDivElement = $state();
    let errorMessage: string = $state("");
    let editorInitPromise: Promise<void> | null = null;
    let stopTrackingToolbarOverflow: (() => void) | undefined;
    let stopTrackingPalette: (() => void) | undefined;
    let retryEditorAfterInitialization = false;
    let destroyed = false;

    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);

    const STIKYNOT_TOOLBAR_OPTIONS = [
        [{ header: 1 }, { header: 2 }, { header: 3 }],
        ["bold", "italic", "underline", "strike"],
        [{ list: "ordered" }, { list: "bullet" }],
        [{ script: "sub" }, { script: "super" }],
        [{ color: [] }, { background: [] }],
        ["blockquote", "code-block"],
        ["link", "image", "clean"],
    ];

    function trackToolbarOverflow(toolbar: HTMLElement): () => void {
        const updateHiddenToolbarActions = () => {
            toolbar.classList.toggle(
                "stikynot-toolbar--has-hidden-actions",
                toolbar.scrollLeft + toolbar.clientWidth < toolbar.scrollWidth - 1
            );
        };
        const toolbarResizeObserver = new ResizeObserver(updateHiddenToolbarActions);
        toolbarResizeObserver.observe(toolbar);
        toolbar.addEventListener("scroll", updateHiddenToolbarActions, { passive: true });
        updateHiddenToolbarActions();
        return () => {
            toolbarResizeObserver.disconnect();
            toolbar.removeEventListener("scroll", updateHiddenToolbarActions);
        };
    }

    async function initializeEditor(): Promise<void> {
        if (isMobile || !advancedEnabled || editor || editorInitPromise || destroyed) return;
        editorInitPromise = (async () => {
            errorMessage = "";
            await tick();
            if (destroyed) return;
            if (!editorContainer || typeof Quill === "undefined") {
                errorMessage = widgetMessage("widget.tasks.couldNotLoadStickyNoteEditor");
                return;
            }

            try {
                editor = new Quill(editorContainer, {
                    theme: "snow",
                    bounds: editorContainer,
                    modules: {
                        toolbar: STIKYNOT_TOOLBAR_OPTIONS,
                        ...(isDesktopHomepage ? { keyboard: { bindings: { tab: false } } } : {}),
                    },
                    placeholder: widgetMessage("widget.tasks.writeANote"),
                });
                const toolbar = editor.getModule("toolbar")?.container as HTMLElement | undefined;
                toolbar?.setAttribute("aria-label", widgetMessage("widget.tasks.stickyNoteFormattingToolbar"));
                if (toolbar) {
                    toolbar.setAttribute("role", "group");
                    for (const control of toolbar.querySelectorAll<HTMLElement>("button, .ql-picker-label")) {
                        const owner = control.closest(".ql-picker") ?? control;
                        const format = [...owner.classList].find((name) => name.startsWith("ql-") && !name.startsWith("ql-picker") && !name.endsWith("-picker"));
                        const label = format && stikynotToolbarLabel(widgetMessage, format.slice(3), control.getAttribute("value") ?? undefined);
                        if (label) {
                            control.setAttribute("title", label);
                            control.setAttribute("aria-label", label);
                        }
                    }
                }
                editor.root.setAttribute("aria-label", widgetMessage("widget.tasks.stickyNoteText"));
                editor.root.setAttribute("role", "textbox");
                editor.root.setAttribute("aria-multiline", "true");
                if (toolbar && isDesktopHomepage) {
                    editorContainer.after(toolbar);
                    toolbar.addEventListener("mousedown", (event) => {
                        if (event.button === 0 && event.target instanceof Element && event.target.closest("button")) {
                            event.preventDefault();
                        }
                    });
                }
                const instanceId = resolveWidgetRuntimeInstanceId(runtimeContext.instanceId, parsedContent);
                if (runtimeContext.deviceViewContext && !instanceId) throw new Error("便签缺少运行实例 ID");
                const saved = runtimeContext.deviceViewContext && instanceId
                    ? await loadWidgetInstanceConfig(runtimeContext.deviceViewContext, instanceId)
                    : null;
                if (!destroyed && editor && typeof saved?.html === "string") {
                    editor.root.innerHTML = saved.html;
                }
                if (!destroyed && editor) {
                    if (toolbar) {
                        stopTrackingToolbarOverflow = trackToolbarOverflow(toolbar);
                        stopTrackingPalette = trackStikynotPalette(toolbar, widgetMessage);
                    }
                    editor.on("text-change", autoSaveContent);
                }
            } catch (e) {
                editor = null;
                const msg = e instanceof Error ? e.message : String(e);
                const truncated = msg.length > 80 ? msg.slice(0, 80) + "..." : msg;
                errorMessage = widgetMessage("widget.tasks.couldNotLoadStickyNoteEditor2", { value1: String(truncated) });
            }
        })();
        try {
            await editorInitPromise;
        } finally {
            editorInitPromise = null;
            if (retryEditorAfterInitialization && advancedEnabled && !editor && !destroyed) {
                retryEditorAfterInitialization = false;
                void initializeEditor();
            }
        }
    }

    onMount(() => subscribeHomepageEntitlement((snapshot) => {
        advancedEnabled = snapshot.advanced;
        if (snapshot.advanced) {
            if (editorInitPromise) retryEditorAfterInitialization = true;
            else void initializeEditor();
        } else {
            retryEditorAfterInitialization = false;
            teardownEditor();
        }
    }));

    function teardownEditor(): void {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
        stopTrackingToolbarOverflow?.();
        stopTrackingToolbarOverflow = undefined;
        stopTrackingPalette?.();
        stopTrackingPalette = undefined;
        editor?.off?.("text-change", autoSaveContent);
        editor = null;
    }

    onDestroy(() => {
        destroyed = true;
        teardownEditor();
    });

    let timeoutId: number | null = null;
    async function autoSaveContent() {
        if (!editor) return;
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
        timeoutId = window.setTimeout(async () => {
            const html = editor?.root?.innerHTML || "";
            const saveconf = {
                ...parsedContent,
                html,
            };
            if (!runtimeContext.deviceViewContext) return;
            const instanceId = resolveWidgetRuntimeInstanceId(runtimeContext.instanceId, parsedContent);
            if (!instanceId) return;
            await saveWidgetInstanceConfig(runtimeContext.deviceViewContext, instanceId, saveconf);
        }, 1000);
    }
</script>

<div
    class="stikynot-display"
    data-stikynot-preset={backgroundPreset.value}
    style:background-image={backgroundImage ? `url(${backgroundImage})` : undefined}
    style:color={customColor || undefined}
>
    {#if isMobile}
        <div class="stikynot-mobile-disabled" role="status">
            <strong>{widgetMessage("widget.tasks.stickyNoteEditingIsUnavailableOnMobile")}</strong>
            <span>{widgetMessage("widget.tasks.theMobileWebviewCannotReliablyOpenAKeyboard")}</span>
        </div>
    {:else if !advancedEnabled}
        <div class="stikynot-lock">
            <AdvancedFeatureLock
                title={widgetMessage("widget.stikynot.title")}
                subtitle={widgetMessage("widget.tasks.jotDownIdeasAndRemindersUsingRichText")}
                icon="edit"
                features={[
                    widgetMessage("widget.tasks.jotDownIdeasAndReminders"),
                    widgetMessage("widget.tasks.richTextEditing"),
                    widgetMessage("widget.tasks.notesAndToDos")
                ]}
                highlights={[widgetMessage("widget.tasks.quickCapture"), widgetMessage("widget.tasks.richText"), widgetMessage("widget.tasks.memo")]}
                compact
            />
        </div>
    {:else if errorMessage}
        <div class="stikynot-error">{errorMessage}</div>
    {:else}
        <div class="stikynot-editor-shell" role="group" aria-label={widgetMessage("widget.tasks.stickyNoteEditor")}>
            {#if !isDesktopHomepage}
                <div class="stikynot-heading">
                    <WidgetSemanticTitle widgetType="stikynot" configuredTitle={widgetMessage("widget.stikynot.title")} semanticLabel={widgetMessage("widget.stikynot.title")} fallbackIcon="iconEdit" />
                </div>
            {/if}
            <div bind:this={editorContainer} class="stikynot-content"></div>
        </div>
    {/if}
</div>

<style lang="scss">
    .stikynot-display {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        background-blend-mode: overlay;
        overflow: hidden;

        .stikynot-lock {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;
        }

        .stikynot-error {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            color: var(--b3-theme-on-surface, #5f6368);
            padding: 1rem;
        }

        .stikynot-editor-shell {
            display: flex;
            flex-direction: column;
            height: 100%;
            min-height: 0;
        }

        .stikynot-heading { display: none; }

        /* ---- editor area (order:1) ---- */
        :global(.ql-container.ql-snow) {
            order: 1;
            flex: 1;
            min-height: 0;
            overflow: hidden;
            border: none !important;
        }

        :global(.ql-editor) {
            min-height: 0;
            padding: 8px 12px;
            font-size: 14px;
            line-height: 1.6;
            overscroll-behavior: contain;
            touch-action: auto;
            -webkit-user-select: text;
            user-select: text;
            -webkit-overflow-scrolling: touch;
        }

        :global(.ql-editor img) {
            max-width: 100%;
            height: auto;
        }

        :global(.ql-editor.ql-blank::before) {
            font-style: italic;
            color: var(--b3-theme-on-surface-light, #9ca3af);
        }

        /* ---- toolbar at bottom (order:2) ---- */
        :global(.ql-toolbar.ql-snow) {
            order: 2;
            border: none !important;
            padding: 2px 4px;
            display: flex;
            align-items: center;
            flex-wrap: nowrap;
            gap: 4px;
            min-width: 0;
            overflow-x: auto;
            overflow-y: visible;
            scrollbar-width: none;
            white-space: nowrap;
            flex-shrink: 0;
            min-height: 32px;
        }

        :global(.ql-toolbar.ql-snow::-webkit-scrollbar) {
            display: none;
        }

        :global(.ql-toolbar.ql-snow.stikynot-toolbar--has-hidden-actions) {
            mask-image: linear-gradient(to right, black calc(100% - 16px), transparent);
        }

        :global(.ql-toolbar.ql-snow .ql-formats) {
            display: inline-flex;
            align-items: center;
            flex-wrap: nowrap;
            gap: 0;
            margin-right: 0;
        }

        :global(.ql-toolbar.ql-snow button) {
            width: 24px;
            height: 26px;
            padding: 3px;
            flex-shrink: 0;
        }

        :global(.ql-toolbar.ql-snow button svg) {
            width: 16px;
            height: 16px;
        }

        :global(.ql-toolbar.ql-snow .ql-picker) {
            flex-shrink: 0;
        }

        :global(.ql-toolbar.ql-snow .ql-picker-options) {
            min-width: auto;
            font-size: 12px;
        }

        .stikynot-mobile-disabled {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 20px;
            box-sizing: border-box;
            color: var(--b3-theme-on-surface, #5f6368);
            text-align: center;

            strong {
                color: var(--b3-theme-on-background, #202124);
                font-size: 15px;
            }

            span {
                max-width: 28rem;
                font-size: 13px;
                line-height: 1.55;
            }
        }

    }
</style>
