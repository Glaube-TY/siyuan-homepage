<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { projectWidgetTitle } from "@/homepage/theme/widgetPresentation/titleCompatibility";
    import { onDestroy, onMount } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import {
        getStatisticalData,
        refreshStatIndexFromRecentDocuments,
        STAT_INDEX_UPDATED_EVENT,
    } from "../../../../tools/statisticalAPI";
    import { sql } from "@/api";
    import { desktopStatisticalColor, isDefaultStatisticalColor } from "./statisticalCardColor";
    import type { WidgetRuntimeContext } from "../../widgetMountRegistry";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
        runtimeContext?: WidgetRuntimeContext;
    }

    let { plugin, contentTypeJson = "{}", placement = "homepage", runtimeContext = {} }: Props = $props();

    let parsedContent = $derived(JSON.parse(contentTypeJson));
    const isMobilePlacement = $derived(placement === "mobile");
    const defaultTitle = widgetMessage("widget.statisticalCard.title");
    const configuredTitle = $derived(parsedContent.data?.statisticalCardTitle || defaultTitle);
    const statisticalCardTitle = $derived(isMobilePlacement
        ? projectWidgetTitle("statisticalCard", configuredTitle, defaultTitle)
        : configuredTitle);
    let statisticalCardTitleSize = $derived(parsedContent.data?.statisticalCardTitleSize || 1);
    let statisticalCardTitleColor = $derived(parsedContent.data?.statisticalCardTitleColor || "#000000");
    let statisticalCardContent = $derived(parsedContent.data?.statisticalCardContent || "notebooksCount");
    const statisticalCardCountSize =
        $derived(parsedContent.data?.statisticalCardCountSize || 2);
    const statisticalCardCountColor =
        $derived(parsedContent.data?.statisticalCardCountColor || "#000000");
    let customSQLCount = $derived(parsedContent.data?.customSQLCount || "");

    let statisticalCount = $state<number | null>(null);
    let statisticalStatus = $state<"ok" | "empty" | "unsupported" | "error">("empty");
    let statisticalMessage = $state("");
    let isInitializing = $state(false);
    let destroyed = false;

    const titleColor = $derived(isMobilePlacement
        ? (isDefaultStatisticalColor(statisticalCardTitleColor) ? "var(--hp-mobile-note-secondary, var(--b3-theme-on-background))" : statisticalCardTitleColor)
        : desktopStatisticalColor(statisticalCardTitleColor, parsedContent.data?.statisticalCardTitleColorCustom === true));
    const countColor = $derived(isMobilePlacement
        ? (isDefaultStatisticalColor(statisticalCardCountColor) ? "var(--b3-theme-on-background)" : statisticalCardCountColor)
        : desktopStatisticalColor(statisticalCardCountColor, parsedContent.data?.statisticalCardCountColorCustom === true));

    let advancedEnabled = $state(false);

    async function loadStatisticalData() {
        await refreshStatIndexFromRecentDocuments(plugin, {
            force: runtimeContext.forceIndexRefresh === true,
        });
        const result = await getStatisticalData(
            statisticalCardContent,
            plugin,
        );
        statisticalCount = typeof result.value === "number" ? result.value : null;
        statisticalStatus = result.status;
        statisticalMessage = result.message || "";
    }

    onMount(async () => {
        advancedEnabled = plugin.ADVANCED;

        if (statisticalCardContent === "customSQLCount") {
            if (!String(customSQLCount || "").trim()) {
                statisticalCount = null;
                statisticalStatus = "empty";
                statisticalMessage = widgetMessage("widget.viz.noSqlQuery");
                return;
            }
            try {
                const res = await sql(customSQLCount);
                statisticalCount = Array.isArray(res) ? res.length : 0;
                statisticalStatus = "ok";
                statisticalMessage = widgetMessage("widget.viz.thisCustomQueryMayScanTheFullDatabase");
            } catch (error) {
                statisticalCount = null;
                statisticalStatus = "error";
                statisticalMessage = error instanceof Error ? error.message : widgetMessage("widget.viz.theSqlQueryFailed");
            }
        } else {
            isInitializing = true;
            statisticalMessage = widgetMessage("widget.viz.loadingStatisticsIndex");
            try {
                await loadStatisticalData();
            } catch (error) {
                statisticalCount = null;
                statisticalStatus = "error";
                statisticalMessage = error instanceof Error ? error.message : widgetMessage("widget.viz.couldNotInitializeTheStatisticsIndexRebuildIt");
            } finally {
                isInitializing = false;
            }
        }
        if (!destroyed) window.addEventListener(STAT_INDEX_UPDATED_EVENT, handleStatIndexUpdated);
    });

    function handleStatIndexUpdated(): void {
        if (statisticalCardContent !== "customSQLCount") void loadStatisticalData();
    }

    onDestroy(() => {
        destroyed = true;
        window.removeEventListener(STAT_INDEX_UPDATED_EVENT, handleStatIndexUpdated);
    });
</script>

<div class:mobile-stat-card={isMobilePlacement} class="content-display">
    {#if advancedEnabled}
        <div class="card-header">
            <div
                class="card-title"
                style="font-size: {statisticalCardTitleSize}rem;" style:color={titleColor}
            >
                {statisticalCardTitle}
            </div>
        </div>
        <div class="card-body">
            {#if isInitializing}
                <div class="statistical-disabled">
                    <strong>{widgetMessage("widget.viz.loadingStatisticsIndex")}</strong>
                </div>
            {:else if statisticalCount === null}
                <div class="statistical-disabled">
                    <strong>
                        {statisticalCardContent === "customSQLCount" && statisticalStatus === "empty"
                            ? widgetMessage("widget.viz.noSqlQuery")
                            : statisticalStatus === "empty" && statisticalMessage.includes("需要重建")
                                ? widgetMessage("widget.viz.theStatisticsIndexNeedsToBeRebuilt")
                                : statisticalStatus === "empty" && statisticalMessage.includes("尚未建立")
                                    ? widgetMessage("widget.viz.theStatisticsIndexHasNotBeenBuilt")
                                    : statisticalStatus === "empty"
                                        ? widgetMessage("widget.viz.noStatisticsToShow")
                            : statisticalStatus === "error"
                                ? widgetMessage("widget.viz.statisticsIndexError")
                                : widgetMessage("widget.viz.noStatisticsToShow")}
                    </strong>
                    {#if statisticalMessage}
                        <span>{statisticalMessage}</span>
                    {/if}
                </div>
            {:else}
                <div
                    class="statistical-count"
                    style="font-size: {statisticalCardCountSize}rem;" style:color={countColor}
                >
                    {statisticalCount}
                </div>
                {#if statisticalMessage && statisticalStatus !== "ok"}
                    <div class="statistical-hint">{statisticalMessage}</div>
                {/if}
            {/if}
        </div>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.statisticalCard.title")}
                subtitle={widgetMessage("widget.viz.displayAKeyStatistic")}
                icon="barChart"
                features={[
                    widgetMessage("widget.viz.dataVisualization"),
                    widgetMessage("widget.viz.chooseAMetric"),
                    widgetMessage("widget.viz.trackAndDisplayStatistics")
                ]}
                highlights={[widgetMessage("widget.viz.dataVisualization2"), widgetMessage("widget.viz.customMetrics"), widgetMessage("widget.viz.keyIndicators")]}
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
        padding: 0.5rem;
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);

        .card-header {
            text-align: center;
            border-bottom: 1px solid var(--b3-border-color);
            padding-bottom: 0.5rem;

            .card-title {
                margin: 0;
                font-weight: 600;
            }
        }

        .card-body {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding-top: 0.5rem;
            gap: 4px;

            .statistical-count {
                font-size: 2.5rem;
                font-weight: 700;
                white-space: nowrap;
                word-break: normal;
                line-height: 1;
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .statistical-disabled {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-align: center;
                line-height: 1.5;

                strong {
                    color: var(--b3-theme-on-surface);
                    font-size: 16px;
                }

                span {
                    color: var(--b3-theme-secondary);
                    font-size: 12px;
                }
            }

            .statistical-hint {
                margin-top: 6px;
                color: var(--b3-theme-secondary);
                font-size: 12px;
                text-align: center;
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

    .mobile-stat-card {
        padding: 12px !important;
        justify-content: center;
        gap: 6px;
        background: linear-gradient(145deg, rgba(79, 70, 229, 0.1), rgba(14, 165, 233, 0.06));
        box-shadow: none;

        .card-header {
            border-bottom: none;
            padding-bottom: 0;
        }

        .card-title {
            font-size: 13px !important;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .card-body {
            padding-top: 0;

            .statistical-disabled span,
            .statistical-hint {
                color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
            }
        }

        .statistical-count {
            font-size: clamp(30px, 12vw, 48px) !important;
            line-height: 1;
            letter-spacing: 0;
        }
    }
</style>
