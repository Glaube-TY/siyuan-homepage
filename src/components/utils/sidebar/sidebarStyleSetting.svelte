<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import { saveLayout as saveSidebarLayout } from "@/components/utils/sidebar/widget_layout";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { setWidgetAppearanceMode } from "@/homepage/theme/widgetAppearance/widgetAppearanceCompat";
    import { setBlockSize } from "../widgetBlock/utils/block-size-handler";

    interface Props {
        // 弹窗接收的 props
        plugin: any;
        onClose: () => void;
        onDelete: () => void;
        // 新增：背景颜色和透明度
        backgroundColor?: string;
        backgroundOpacity?: number;
        // 新增：边框颜色和粗细
        borderColor?: string;
        borderWidth?: number;
        blockElement?: HTMLElement | null;
    }

    let {
        plugin,
        onClose,
        onDelete,
        backgroundColor = $bindable("#ffffff"),
        backgroundOpacity = $bindable(0.5),
        borderColor = $bindable("#000000"),
        borderWidth = $bindable(1),
        blockElement = null,
    }: Props = $props();
    const { t } = useI18n(() => plugin);

    const rowSpans = [1, 2, 3, 4];
    let savingSize = $state(false);

    async function applySize(rows: number, columns: number): Promise<void> {
        const element = blockElement;
        const container = element?.parentElement;
        if (!element || !container?.isConnected || savingSize) return;

        const previousStyle = element.getAttribute("style");
        savingSize = true;
        try {
            await setBlockSize(element, rows * 10 + columns, rowSpans.length);
            if (!(await saveSidebarLayout(plugin, container))) {
                throw new Error("侧边栏布局保存被拒绝");
            }
        } catch (error) {
            if (previousStyle === null) element.removeAttribute("style");
            else element.setAttribute("style", previousStyle);
            console.warn("[Sidebar] 保存组件尺寸失败", error);
            showMessage(t("shell.couldNotSaveTheWidgetSizeTry"), 5000, "error");
            return;
        } finally {
            savingSize = false;
        }
        onClose();
    }

    function customizeAppearance(element: HTMLElement) {
        if (element.dataset.hpWidgetAppearance !== "inherit") return;
        element.style.backgroundColor = "var(--b3-theme-surface, Canvas)";
        element.style.border = "1px solid var(--b3-border-color, ButtonBorder)";
        element.style.borderRadius = "10px";
        setWidgetAppearanceMode(element, "custom");
    }

    // 更新背景的方法
    function updateBackground() {
        const rgbaColor = hexToRgba(backgroundColor, backgroundOpacity);
        if (blockElement) {
            customizeAppearance(blockElement);
            blockElement.style.backgroundColor = rgbaColor;
        }
    }

    // 更新边框的方法
    function updateBorder() {
        if (blockElement) {
            customizeAppearance(blockElement);
            blockElement.style.borderColor = borderColor;
            blockElement.style.borderWidth = `${borderWidth}px`;
            blockElement.style.borderStyle = "solid";
        }
    }

    // 将 hex 转换为 rgba
    function hexToRgba(hex: string, opacity: number): string {
        const bigint = parseInt(hex.slice(1), 16);
        const r = (bigint >> 16) & 255;
        const g = (bigint >> 8) & 255;
        const b = bigint & 255;
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }

    // 从元素获取当前样式并赋值给变量
    function loadCurrentStyles() {
        if (!blockElement) return;

        const computedStyle = window.getComputedStyle(blockElement);

        // 设置背景颜色和透明度
        const bgColor = computedStyle.backgroundColor;
        const rgbaMatch = bgColor.match(
            /rgba?\((\d+[\d.]*),\s*(\d+[\d.]*),\s*(\d+[\d.]*)[\s,]*(\d*\.?\d*)?\)/i,
        );
        if (rgbaMatch) {
            const r = parseFloat(rgbaMatch[1]);
            const g = parseFloat(rgbaMatch[2]);
            const b = parseFloat(rgbaMatch[3]);
            const a = rgbaMatch[4] ? parseFloat(rgbaMatch[4]) : 1;

            backgroundColor = convertToHex(`rgb(${r},${g},${b})`) || "#ffffff";
            backgroundOpacity = a;
        }

        // 设置边框颜色
        const currentBorderColor = computedStyle.borderColor;
        if (currentBorderColor && currentBorderColor !== "transparent") {
            borderColor = convertToHex(currentBorderColor) || borderColor;
        }

        // 设置边框宽度
        const currentBorderWidth = computedStyle.borderWidth;
        if (currentBorderWidth) {
            const widthValue = parseFloat(currentBorderWidth);
            if (!isNaN(widthValue)) {
                borderWidth = widthValue;
            }
        }
    }

    // 统一颜色转换器
    function convertToHex(color: string): string | null {
        const matches = color.match(/(\d+(\.\d+)?)/g);
        if (!matches) return null;

        const values = matches.map(Number);

        // 辅助函数：十进制转两位十六进制
        function toHex(value: number): string {
            const hex = Math.min(255, Math.max(0, Math.round(value))).toString(
                16,
            );
            return hex.length === 1 ? "0" + hex : hex;
        }

        // 处理 RGB
        if (values.length === 3) {
            const [r, g, b] = values;
            return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
        }

        // 处理 RGBA（混合到白色背景）
        if (values.length === 4) {
            const [r, g, b, a] = values;
            const blend = (c: number) => Math.round((1 - a) * 255 + a * c);
            const blendedR = blend(r);
            const blendedG = blend(g);
            const blendedB = blend(b);
            return `#${toHex(blendedR)}${toHex(blendedG)}${toHex(blendedB)}`;
        }

        return null;
    }

    onMount(() => {
        loadCurrentStyles();
    });
</script>

<div class="settings-group" aria-busy={savingSize}>
    <div class="setting-item">
        <div class="size-options-row">
            <h4>{t("shell.resize")}</h4>

            {#each [1, 2] as columns (columns)}
                {@const label = t(columns === 1 ? "shell.sidebar.oneColumn" : "shell.sidebar.twoColumns")}
                <div class="size-options-group" role="group" aria-label={label}>
                    <span>{label}</span>
                    <div class="size-options">
                        {#each rowSpans as rows (rows)}
                            <button
                                type="button"
                                class="b3-button b3-button--outline size-option"
                                aria-label={t("shell.setSizeToRowsColumns", { rows: rows, columns: columns })}
                                disabled={savingSize}
                                onclick={() => applySize(rows, columns)}
                            >
                                {rows}×{columns}
                            </button>
                        {/each}
                    </div>
                </div>
            {/each}
        </div>
    </div>

    <div class="setting-item">
        <div class="style-controls-row">
            <h4 style="margin-bottom: 0.5rem;">{t("shell.customStyle")}</h4>

            <!-- 第一行：背景颜色 + 背景透明度 -->
            <div class="style-subgroup" style="margin-bottom: 0.5rem; ">
                <!-- 颜色选择器 -->
                <div class="color-picker-group">
                    <label for="bg-color">{t("shell.backgroundColor")}</label>
                    <input
                        id="bg-color"
                        type="color"
                        bind:value={backgroundColor}
                        disabled={savingSize}
                        onchange={() => {
                            updateBackground();
                        saveSidebarLayout(plugin);
                        }}
                    />
                </div>

                <!-- 透明度滑块 -->
                <div class="opacity-slider-group">
                    <label for="bg-opacity">{t("shell.backgroundOpacity")}</label>
                    <input
                        id="bg-opacity"
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        bind:value={backgroundOpacity}
                        disabled={savingSize}
                        oninput={() => {
                            updateBackground();
                        saveSidebarLayout(plugin);
                        }}
                    />
                    <span>{Math.round(backgroundOpacity * 100)}%</span>
                </div>
            </div>

            <!-- 第二行：边框颜色 + 边框粗细 -->
            <div class="style-subgroup">
                <!-- 边框颜色选择器 -->
                <div class="border-color-picker-group">
                    <label for="border-color">{t("shell.borderColor")}</label>
                    <input
                        id="border-color"
                        type="color"
                        bind:value={borderColor}
                        disabled={savingSize}
                        onchange={() => {
                            updateBorder();
                        saveSidebarLayout(plugin);
                        }}
                    />
                </div>

                <!-- 边框粗细滑块 -->
                <div class="border-width-slider-group">
                    <label for="border-width">{t("shell.borderWidth")}</label>
                    <input
                        id="border-width"
                        type="range"
                        min="0"
                        max="10"
                        step="1"
                        bind:value={borderWidth}
                        disabled={savingSize}
                        oninput={() => {
                            updateBorder();
                            saveSidebarLayout(plugin);
                        }}
                    />
                    <span>{borderWidth}px</span>
                </div>
            </div>
        </div>
    </div>

    <!-- 操作按钮：删除和取消在一行 -->
    <div class="action-buttons-row">
        <button class="delete-button" disabled={savingSize} onclick={onDelete}>
            <SiyuanIcon name="delete" size={14} />
            <span>{t("shell.deleteWidget")}</span>
        </button>
        <button class="cancel-button" disabled={savingSize} onclick={onClose}>
            <SiyuanIcon name="cancel" size={14} />
            <span>{t("common.cancel")}</span>
        </button>
    </div>
</div>

<style lang="scss">
    .settings-group {
        display: inline-flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        border-bottom: 1px solid var(--b3-border-color);

        .style-subgroup {
            display: flex;
            gap: 1rem;
            flex-direction: column;
            align-items: center;
        }

        .style-controls-row,
        .size-options-row {
            display: flex;
            gap: 0.5rem;
            flex-direction: column;
            align-items: center;
        }

        .size-options-row h4 {
            margin: 0 0 0.25rem;
        }

        .size-options-group,
        .size-options {
            display: flex;
            gap: 0.5rem;
            flex-wrap: wrap;
            align-items: center;
            justify-content: center;
        }

        .size-option {
            min-inline-size: 2.375rem;
        }

        .color-picker-group label,
        .opacity-slider-group label,
        .border-color-picker-group label,
        .border-width-slider-group label {
            font-size: 13px;
            margin-bottom: 4px;
            font-weight: 500;
        }

        input[type="color"] {
            width: 32px;
            height: 32px;
            border-radius: 6px;
            padding: 3px;
            border: 2px solid var(--b3-border-color);
        }

        input[type="range"] {
            accent-color: var(--b3-theme-primary);
            height: 4px;
        }

        .opacity-slider-group span,
        .border-width-slider-group span {
            min-width: 40px;
            background: var(--b3-theme-background);
            padding: 2px 8px;
            border-radius: 4px;
            margin-left: 12px;
        }

        .action-buttons-row {
            display: flex;
            justify-content: space-between;
            margin-top: 1rem;
        }

        .delete-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            background: linear-gradient(45deg, #ef4444 0%, #dc2626 100%);
            box-shadow: 0 2px 4px rgba(220, 38, 38, 0.2);
            color: white;
            border: none;
            padding: 0.4rem 0.8rem;
            border-radius: 6px;
            cursor: pointer;
        }

        .cancel-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            background: linear-gradient(45deg, #f1f5f9 0%, #e2e8f0 100%);
            color: #475569;
            border: none;
            padding: 0.4rem 0.8rem;
            border-radius: 6px;
            cursor: pointer;
        }

        .style-controls-row > .style-subgroup {
            display: flex;
            gap: 1rem;
            width: 100%;
            padding-left: 1rem;
            align-items: center;
        }
    }
</style>
