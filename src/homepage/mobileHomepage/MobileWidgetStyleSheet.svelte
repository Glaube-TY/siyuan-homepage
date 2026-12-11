<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { setBlockSize } from "../../components/utils/widgetBlock/utils/block-size-handler";
    import { getMobileWidgetLabel } from "./mobile-widget-categories";
    import {
        applyMobileCardBackground,
        applyMobileCardBorder,
        readMobileCardBackgroundMode,
        readMobileCardSize,
        type MobileCardBackgroundMode,
    } from "./mobileWidgetAppearance";
    import type { MobileHomepageSection } from "./mobileSectionLayout";

    const { t } = useI18n();

    interface Props {
        blockElement: HTMLElement;
        widgetType?: string;
        sections: MobileHomepageSection[];
        sectionId: string;
        onClose: () => void;
        onDelete: () => void | Promise<void>;
        onStyleChanged: () => boolean | Promise<boolean>;
        onSectionChanged: (sectionId: string) => void | Promise<void>;
    }

    let {
        blockElement,
        widgetType = "",
        sections,
        sectionId,
        onClose,
        onDelete,
        onStyleChanged,
        onSectionChanged,
    }: Props = $props();

    let backgroundColor = $state("#ffffff");
    let backgroundOpacity = $state(0.72);
    let borderEnabled = $state(true);
    let borderColor = $state("#e5e7eb");
    let borderWidth = $state(1);
    let selectedSize = $state(11);
    let backgroundMode = $state<MobileCardBackgroundMode>("theme");
    let styleSaving = $state(false);

    const sizeOptions = [
        { label: t("mobile.smallCard"), detail: "1x1", value: 11, cells: [0] },
        { label: t("mobile.wideCard"), detail: "2x1", value: 12, cells: [0, 1] },
        { label: t("mobile.tallCard"), detail: "1x2", value: 21, cells: [0, 2] },
        { label: t("mobile.largeCard"), detail: "2x2", value: 22, cells: [0, 1, 2, 3] },
        { label: t("mobile.extraTallCard"), detail: "2x3", value: 32, cells: [0, 1, 2, 3, 4, 5] },
        { label: t("mobile.fullWidth"), detail: "2x4", value: 42, cells: [0, 1, 2, 3, 4, 5, 6, 7] },
    ];

    function hexToRgba(hex: string, opacity: number): string {
        const normalized = hex.replace("#", "");
        const value = parseInt(normalized.length === 3
            ? normalized.split("").map((char) => char + char).join("")
            : normalized, 16);
        const r = (value >> 16) & 255;
        const g = (value >> 8) & 255;
        const b = value & 255;
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }

    function toHex(color: string): string | null {
        const values = color.match(/(\d+(\.\d+)?)/g)?.map(Number);
        if (!values || values.length < 3) return null;
        const [r, g, b] = values;
        const toPair = (value: number) => Math.min(255, Math.max(0, Math.round(value)))
            .toString(16)
            .padStart(2, "0");
        return `#${toPair(r)}${toPair(g)}${toPair(b)}`;
    }

    async function commitBackground(color: string | null): Promise<boolean> {
        if (styleSaving) return false;
        styleSaving = true;
        const restoreBackground = applyMobileCardBackground(blockElement, color);
        try {
            if (await onStyleChanged()) return true;
            restoreBackground();
            return false;
        } finally {
            styleSaving = false;
        }
    }

    async function selectBackgroundMode(mode: MobileCardBackgroundMode): Promise<void> {
        if (mode === backgroundMode || styleSaving) return;
        if (mode === "theme" && !(await commitBackground(null))) return;
        backgroundMode = mode;
    }

    function commitCustomBackground(): void {
        void commitBackground(hexToRgba(backgroundColor, backgroundOpacity));
    }

    async function commitBorder(): Promise<void> {
        if (styleSaving) return;
        styleSaving = true;
        try {
            applyMobileCardBorder(blockElement, borderColor, borderEnabled ? borderWidth : 0);
            await onStyleChanged();
        } finally {
            styleSaving = false;
        }
    }

    async function applySize(size: number): Promise<void> {
        if (styleSaving || size === selectedSize) return;
        styleSaving = true;
        const { style } = blockElement;
        const { gridColumn, gridRow, aspectRatio } = style;
        const previousSize = selectedSize;
        selectedSize = size;
        try {
            await setBlockSize(blockElement, size, Math.max(2, Math.floor(size / 10)));
            if (!(await onStyleChanged())) {
                style.gridColumn = gridColumn;
                style.gridRow = gridRow;
                style.aspectRatio = aspectRatio;
                selectedSize = previousSize;
            }
        } finally {
            styleSaving = false;
        }
    }

    onMount(() => {
        const computed = window.getComputedStyle(blockElement);
        backgroundMode = readMobileCardBackgroundMode(blockElement);
        selectedSize = readMobileCardSize(blockElement.style);
        const storedBackground = blockElement.style.backgroundColor || computed.backgroundColor;
        const bgHex = toHex(storedBackground);
        if (bgHex) backgroundColor = bgHex;
        const rgba = storedBackground.match(/rgba?\(([^)]+)\)/i);
        if (rgba) {
            const parts = rgba[1].split(",").map((part) => Number(part.trim()));
            if (parts.length >= 4 && !Number.isNaN(parts[3])) {
                backgroundOpacity = Math.round(parts[3] * 100) / 100;
            }
        }
        const nextBorderWidth = parseInt(computed.borderWidth || "1", 10);
        borderWidth = Number.isFinite(nextBorderWidth)
            ? Math.min(4, Math.max(0, nextBorderWidth))
            : 1;
        borderEnabled = borderWidth > 0 && computed.borderStyle !== "none";
        const borderHex = toHex(computed.borderColor);
        if (borderHex) borderColor = borderHex;
    });
</script>

<button class="mobile-widget-sheet-backdrop" type="button" aria-label={t("mobile.closeStyleSettings")} disabled={styleSaving} onclick={onClose}></button>
<div class="mobile-widget-sheet mobile-widget-style-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.widgetStyleSettings")}>
    <header class="mobile-widget-sheet-header">
        <div>
            <div class="mobile-widget-sheet-eyebrow">{t("mobile.styleSettings")}</div>
            <h3>{getMobileWidgetLabel(widgetType, t)}</h3>
        </div>
        <button class="mobile-widget-sheet-close" type="button" aria-label={t("common.close")} disabled={styleSaving} onclick={onClose}>
            <SiyuanIcon name="cancel" size={16} />
        </button>
    </header>

    <div class="mobile-widget-sheet-body">
        <section class="mobile-style-section">
            <h4>{t("mobile.homepageSections")}</h4>
            <label class="mobile-field-row mobile-field-row-wide">
                <span>{t("mobile.placement")}</span>
                <select value={sectionId} disabled={styleSaving} onchange={(event) => void onSectionChanged(
                    (event.currentTarget as HTMLSelectElement).value,
                )}>
                    {#each sections as section}
                        <option value={section.id}>{section.name}</option>
                    {/each}
                </select>
            </label>
        </section>

        <section class="mobile-style-section">
            <h4>{t("mobile.cardSize")}</h4>
            <div class="mobile-size-grid">
                {#each sizeOptions as option}
                    <button
                        type="button"
                        class="mobile-size-option"
                        class:active={selectedSize === option.value}
                        aria-pressed={selectedSize === option.value}
                        disabled={styleSaving}
                        onclick={() => applySize(option.value)}
                    >
                        {#if selectedSize === option.value}
                            <SiyuanIcon className="mobile-size-selected" name="check" size={16} />
                        {/if}
                        <span class="mobile-size-preview" aria-hidden="true">
                            {#each [0, 1, 2, 3, 4, 5, 6, 7] as cell}
                                <span class:active={option.cells.includes(cell)}></span>
                            {/each}
                        </span>
                        <strong>{option.label}</strong>
                        <small>{option.detail}</small>
                    </button>
                {/each}
            </div>
        </section>

        <section class="mobile-style-section">
            <h4>{t("mobile.background")}</h4>
            <div class="mobile-background-mode" role="group" aria-label={t("mobile.cardBackground")}>
                <button type="button" aria-pressed={backgroundMode === "theme"} disabled={styleSaving} onclick={() => selectBackgroundMode("theme")}>
                    {t("mobile.followTheme")}
                </button>
                <button type="button" aria-pressed={backgroundMode === "custom"} disabled={styleSaving} onclick={() => selectBackgroundMode("custom")}>
                    {t("mobile.customColor")}
                </button>
            </div>
            {#if backgroundMode === "custom"}
                <label class="mobile-field-row">
                    <span>{t("mobile.color")}</span>
                    <input type="color" aria-label={t("mobile.backgroundColor")} bind:value={backgroundColor} disabled={styleSaving} onchange={commitCustomBackground} />
                    <em>{backgroundColor.toUpperCase()}</em>
                </label>
                <label class="mobile-field-row">
                    <span>{t("mobile.opacity")}</span>
                    <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        bind:value={backgroundOpacity}
                        disabled={styleSaving}
                        onchange={commitCustomBackground}
                    />
                    <em>{Math.round(backgroundOpacity * 100)}%</em>
                </label>
            {/if}
        </section>

        <section class="mobile-style-section">
            <h4>{t("mobile.border")}</h4>
            <label class="mobile-field-row">
                <span>{t("mobile.showBorder")}</span>
                <input
                    type="checkbox"
                    class="b3-switch fn__flex-center"
                    bind:checked={borderEnabled}
                    disabled={styleSaving}
                    onchange={() => void commitBorder()}
                />
            </label>
            <label class="mobile-field-row">
                <span>{t("mobile.color")}</span>
                <input type="color" aria-label={t("mobile.borderColor")} bind:value={borderColor} disabled={styleSaving} onchange={() => void commitBorder()} />
            </label>
            <label class="mobile-field-row">
                <span>{t("mobile.width2")}</span>
                <select bind:value={borderWidth} disabled={styleSaving} onchange={() => void commitBorder()}>
                    {#each [0, 1, 2, 3, 4] as width}
                        <option value={width}>{width}px</option>
                    {/each}
                </select>
            </label>
        </section>

        <section class="mobile-style-section mobile-danger-section">
            <h4>{t("mobile.deleteWidget")}</h4>
            <p>{t("mobile.removeThisWidgetFromTheMobileHomepage2")}</p>
            <button type="button" class="mobile-danger-button" disabled={styleSaving} onclick={onDelete}>
                <SiyuanIcon name="delete" size={16} />
                <span>{t("shell.deleteWidget")}</span>
            </button>
        </section>
    </div>
</div>
