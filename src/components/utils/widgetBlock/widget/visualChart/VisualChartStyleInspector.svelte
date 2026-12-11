<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { VISUAL_CHART_PALETTE_PRESETS, VISUAL_CHART_TYPE_HELP } from "@/features/visual-chart/visual-chart-presets";
    import { VISUAL_CHART_TYPE_OPTIONS, type VisualChartConfig } from "@/features/visual-chart/visual-chart-types";
    const { t: workspaceMessage } = useI18n();

    interface Props { config: VisualChartConfig }
    let { config = $bindable() }: Props = $props();

    const chartMeta = $derived(VISUAL_CHART_TYPE_OPTIONS.find((item) => item.value === config.chartType) || VISUAL_CHART_TYPE_OPTIONS[0]);
    const lineChart = $derived(config.chartType === "line" || config.chartType === "area");
    const barChart = $derived(config.chartType === "bar" || config.chartType === "horizontalBar");
    const pieChart = $derived(config.chartType === "pie" || config.chartType === "donut");
    const axisChart = $derived(["line", "area", "bar", "horizontalBar", "scatter", "heatmap"].includes(config.chartType));
    const supportsLegend = $derived(["line", "area", "bar", "horizontalBar", "pie", "donut", "scatter", "radar", "funnel"].includes(config.chartType));
    const supportsLabels = $derived(!["progress", "gauge", "wordCloud"].includes(config.chartType));

    function applyPalette(colors: readonly string[]): void {
        config.appearance.palette = [...colors];
    }

    function setPaletteColor(index: number, event: Event): void {
        const colors = [...config.appearance.palette];
        colors[index] = (event.currentTarget as HTMLInputElement).value;
        config.appearance.palette = colors;
    }

    function removePaletteColor(index: number): void {
        if (config.appearance.palette.length <= 2) return;
        config.appearance.palette = config.appearance.palette.filter((_, itemIndex) => itemIndex !== index);
    }

    function addPaletteColor(): void {
        if (config.appearance.palette.length >= 12) return;
        const fallback = VISUAL_CHART_PALETTE_PRESETS[0].colors[config.appearance.palette.length % VISUAL_CHART_PALETTE_PRESETS[0].colors.length];
        config.appearance.palette = [...config.appearance.palette, fallback];
    }

    function setTransparent(event: Event): void {
        config.appearance.background = (event.currentTarget as HTMLInputElement).checked ? "transparent" : "#ffffff";
    }

    function setThemeText(event: Event): void {
        config.appearance.textColor = (event.currentTarget as HTMLInputElement).checked ? "" : "#2f3441";
    }

    function setPieOuterRadius(event: Event): void {
        config.detail.pieOuterRadius = Number((event.currentTarget as HTMLInputElement).value);
        config.appearance.donutInnerRadius = Math.min(config.appearance.donutInnerRadius, config.detail.pieOuterRadius - 5);
    }
</script>

<div class="style-inspector">
    <section class="chart-context">
        <div><span>{workspaceMessage(chartMeta.groupKey)}</span><strong>{workspaceMessage(chartMeta.labelKey)} {workspaceMessage("workspaces.chart.chartAppearance")}</strong><p>{workspaceMessage(VISUAL_CHART_TYPE_HELP[config.chartType])}</p></div>
        <span class="live-badge">{workspaceMessage("workspaces.chart.livePreview")}</span>
    </section>

    <section class="specific-settings">
        <div class="section-heading"><div><h3>{workspaceMessage(chartMeta.labelKey)} {workspaceMessage("mobile.action.settings.label")}</h3><p>{workspaceMessage("workspaces.chart.optionsForTheCurrentChartType")}</p></div></div>

        {#if axisChart}<div class="two-fields axis-titles"><label>{workspaceMessage("workspaces.chart.xAxisTitle")}<input bind:value={config.detail.xAxisTitle} placeholder={workspaceMessage("workspaces.chart.optional")} /></label><label>{workspaceMessage("workspaces.chart.yAxisTitle")}<input bind:value={config.detail.yAxisTitle} placeholder={workspaceMessage("workspaces.chart.optional")} /></label></div>{/if}

        {#if lineChart}
            <fieldset><legend>{workspaceMessage("workspaces.chart.lineShape")}</legend><div class="choice-grid three">
                {#each [{value:"straight",label:workspaceMessage("workspaces.chart.option.straight")},{value:"smooth",label:workspaceMessage("workspaces.chart.option.smooth")},{value:"step",label:workspaceMessage("workspaces.chart.option.step")}] as item}
                    <button type="button" class:active={config.detail.lineCurve === item.value} aria-pressed={config.detail.lineCurve === item.value} onclick={() => config.detail.lineCurve = item.value as typeof config.detail.lineCurve}>{item.label}</button>
                {/each}
            </div></fieldset>
            <fieldset><legend>{workspaceMessage("workspaces.chart.lineStyle")}</legend><div class="choice-grid three">
                {#each [{value:"solid",label:workspaceMessage("workspaces.chart.option.solid")},{value:"dashed",label:workspaceMessage("workspaces.chart.option.dashed")},{value:"dotted",label:workspaceMessage("workspaces.chart.option.dotted")}] as item}
                    <button type="button" class:active={config.detail.lineStyle === item.value} aria-pressed={config.detail.lineStyle === item.value} onclick={() => config.detail.lineStyle = item.value as typeof config.detail.lineStyle}>{item.label}</button>
                {/each}
            </div></fieldset>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.lineWidth")} <output>{config.appearance.lineWidth}px</output></span><input type="range" min="1" max="10" bind:value={config.appearance.lineWidth} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showDataPoints")}</strong><small>{workspaceMessage("workspaces.chart.markEachDataPoint")}</small></span><input type="checkbox" bind:checked={config.detail.lineShowSymbols} /></label>
            {#if config.detail.lineShowSymbols}<fieldset><legend>{workspaceMessage("workspaces.chart.pointShape")}</legend><div class="choice-grid three">
                {#each [{value:"circle",label:workspaceMessage("settings.circle")},{value:"rect",label:workspaceMessage("settings.square")},{value:"triangle",label:workspaceMessage("workspaces.chart.option.triangle")},{value:"diamond",label:workspaceMessage("workspaces.chart.option.diamond")},{value:"pin",label:workspaceMessage("workspaces.chart.option.pin")},{value:"arrow",label:workspaceMessage("workspaces.chart.option.arrow")}] as item}
                    <button type="button" class:active={config.detail.lineSymbol === item.value} aria-pressed={config.detail.lineSymbol === item.value} onclick={() => config.detail.lineSymbol = item.value as typeof config.detail.lineSymbol}>{item.label}</button>
                {/each}
            </div></fieldset><label class="range-field"><span>{workspaceMessage("workspaces.chart.pointSize")} <output>{config.appearance.symbolSize}px</output></span><input type="range" min="2" max="30" bind:value={config.appearance.symbolSize} /></label>{/if}
            {#if config.chartType === "line"}<label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.fillBelowTheLine")}</strong><small>{workspaceMessage("workspaces.chart.fillTheAreaToShowTheScale")}</small></span><input type="checkbox" bind:checked={config.appearance.showArea} /></label>{/if}
            {#if config.chartType === "area" || config.appearance.showArea}<label class="range-field"><span>{workspaceMessage("workspaces.chart.fillOpacity")} <output>{config.detail.lineAreaOpacity}%</output></span><input type="range" min="5" max="70" bind:value={config.detail.lineAreaOpacity} /></label>{/if}
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.stackSeries")}</strong><small>{workspaceMessage("workspaces.chart.displayCumulativeValuesAcrossSeries")}</small></span><input type="checkbox" bind:checked={config.appearance.stacked} /></label>
        {:else if barChart}
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.barWidth")} <output>{config.detail.barWidth}px</output></span><input type="range" min="8" max="100" bind:value={config.detail.barWidth} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.barGap")} <output>{config.detail.barGap}%</output></span><input type="range" min="-50" max="100" bind:value={config.detail.barGap} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.cornerRadius")} <output>{config.appearance.barRadius}px</output></span><input type="range" min="0" max="30" bind:value={config.appearance.barRadius} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showBarTracks")}</strong><small>{workspaceMessage("workspaces.chart.showRemainingSpaceForEachItem")}</small></span><input type="checkbox" bind:checked={config.detail.barShowBackground} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.stackSeries")}</strong><small>{workspaceMessage("workspaces.chart.compareTotalsAndIndividualParts")}</small></span><input type="checkbox" bind:checked={config.appearance.stacked} /></label>
        {:else if config.chartType === "progress"}
            <fieldset><legend>{workspaceMessage("workspaces.chart.values")}</legend><div class="choice-grid three">
                {#each [{value:"valueTarget",label:workspaceMessage("workspaces.chart.option.valueTarget")},{value:"percent",label:workspaceMessage("workspaces.chart.option.percentComplete")},{value:"value",label:workspaceMessage("workspaces.chart.option.valueOnly")}] as item}
                    <button type="button" class:active={config.detail.progressLabelMode === item.value} aria-pressed={config.detail.progressLabelMode === item.value} onclick={() => config.detail.progressLabelMode = item.value as typeof config.detail.progressLabelMode}>{item.label}</button>
                {/each}
            </div></fieldset>
            <fieldset><legend>{workspaceMessage("workspaces.chart.valuePosition")}</legend><div class="choice-grid two-column"><button type="button" class:active={config.detail.progressLabelPosition === "right"} aria-pressed={config.detail.progressLabelPosition === "right"} onclick={() => config.detail.progressLabelPosition = "right"}>{workspaceMessage("workspaces.chart.toTheRightOfTheBar")}</button><button type="button" class:active={config.detail.progressLabelPosition === "inside"} aria-pressed={config.detail.progressLabelPosition === "inside"} onclick={() => config.detail.progressLabelPosition = "inside"}>{workspaceMessage("workspaces.chart.insideTheBar")}</button></div></fieldset>
            <label>{workspaceMessage("workspaces.chart.fixedTargetWhenNoFieldIsMapped")}<input type="number" min="0.000001" bind:value={config.detail.progressDefaultTarget} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.barThickness")} <output>{config.detail.progressBarHeight}px</output></span><input type="range" min="6" max="48" bind:value={config.detail.progressBarHeight} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.trackOpacity")} <output>{config.detail.progressTrackOpacity}%</output></span><input type="range" min="5" max="60" bind:value={config.detail.progressTrackOpacity} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.roundBarEnds")}</strong><small>{workspaceMessage("workspaces.chart.turnOffForSquaredBars")}</small></span><input type="checkbox" bind:checked={config.detail.progressRounded} /></label>
        {:else if pieChart}
            <fieldset><legend>{workspaceMessage("workspaces.chart.sliceShape")}</legend><div class="choice-grid three">
                {#each [{value:"none",label:workspaceMessage("widget.custom.standard")},{value:"radius",label:workspaceMessage("workspaces.chart.option.radiusRose")},{value:"area",label:workspaceMessage("workspaces.chart.option.areaRose")}] as item}
                    <button type="button" class:active={config.detail.pieRoseType === item.value} aria-pressed={config.detail.pieRoseType === item.value} onclick={() => config.detail.pieRoseType = item.value as typeof config.detail.pieRoseType}>{item.label}</button>
                {/each}
            </div></fieldset>
            <fieldset><legend>{workspaceMessage("workspaces.chart.labelContents")}</legend><div class="choice-grid two-column">
                {#each [{value:"namePercent",label:workspaceMessage("workspaces.chart.option.nameAndShare")},{value:"name",label:workspaceMessage("workspaces.chart.option.nameOnly")},{value:"percent",label:workspaceMessage("workspaces.chart.option.shareOnly")},{value:"value",label:workspaceMessage("workspaces.chart.option.valueOnly2")}] as item}
                    <button type="button" class:active={config.detail.pieLabelContent === item.value} aria-pressed={config.detail.pieLabelContent === item.value} onclick={() => config.detail.pieLabelContent = item.value as typeof config.detail.pieLabelContent}>{item.label}</button>
                {/each}
            </div></fieldset>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.chartSize")} <output>{config.detail.pieOuterRadius}%</output></span><input type="range" min="40" max="90" value={config.detail.pieOuterRadius} oninput={setPieOuterRadius} /></label>
            {#if config.chartType === "donut"}<label class="range-field"><span>{workspaceMessage("workspaces.chart.centerGap")} <output>{config.appearance.donutInnerRadius}%</output></span><input type="range" min="10" max={config.detail.pieOuterRadius - 5} bind:value={config.appearance.donutInnerRadius} /></label>{/if}
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.sliceGap")} <output>{config.detail.pieBorderWidth}px</output></span><input type="range" min="0" max="12" bind:value={config.detail.pieBorderWidth} /></label>
        {:else if config.chartType === "scatter"}
            <fieldset><legend>{workspaceMessage("workspaces.chart.pointShape")}</legend><div class="choice-grid three">
                {#each [{value:"circle",label:workspaceMessage("settings.circle")},{value:"rect",label:workspaceMessage("settings.square")},{value:"triangle",label:workspaceMessage("workspaces.chart.option.triangle")},{value:"diamond",label:workspaceMessage("workspaces.chart.option.diamond")},{value:"pin",label:workspaceMessage("workspaces.chart.option.pin")}] as item}
                    <button type="button" class:active={config.detail.scatterSymbol === item.value} aria-pressed={config.detail.scatterSymbol === item.value} onclick={() => config.detail.scatterSymbol = item.value as typeof config.detail.scatterSymbol}>{item.label}</button>
                {/each}
            </div></fieldset>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.pointSize")} <output>{config.appearance.symbolSize}px</output></span><input type="range" min="3" max="30" bind:value={config.appearance.symbolSize} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.pointOpacity")} <output>{config.detail.scatterOpacity}%</output></span><input type="range" min="10" max="100" bind:value={config.detail.scatterOpacity} /></label>
        {:else if config.chartType === "radar"}
            <fieldset><legend>{workspaceMessage("workspaces.chart.gridShape")}</legend><div class="choice-grid two-column">
                <button type="button" class:active={config.detail.radarShape === "polygon"} aria-pressed={config.detail.radarShape === "polygon"} onclick={() => config.detail.radarShape = "polygon"}>{workspaceMessage("workspaces.chart.polygon")}</button>
                <button type="button" class:active={config.detail.radarShape === "circle"} aria-pressed={config.detail.radarShape === "circle"} onclick={() => config.detail.radarShape = "circle"}>{workspaceMessage("settings.circle")}</button>
            </div></fieldset>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.gridLevels")} <output>{config.detail.radarSplitNumber}</output></span><input type="range" min="2" max="10" bind:value={config.detail.radarSplitNumber} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.fillArea")} <output>{config.detail.radarFillOpacity}%</output></span><input type="range" min="0" max="70" bind:value={config.detail.radarFillOpacity} /></label>
        {:else if config.chartType === "heatmap"}
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showColorScale")}</strong><small>{workspaceMessage("workspaces.chart.showTheValuesRepresentedByEachColor")}</small></span><input type="checkbox" bind:checked={config.detail.heatmapShowScale} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.reverseColorScale")}</strong><small>{workspaceMessage("workspaces.chart.swapColorsForLowAndHighValues")}</small></span><input type="checkbox" bind:checked={config.detail.heatmapReverse} /></label>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.cellGap")} <output>{config.detail.heatmapBorderWidth}px</output></span><input type="range" min="0" max="8" bind:value={config.detail.heatmapBorderWidth} /></label>
        {:else if config.chartType === "funnel"}
            <fieldset><legend>{workspaceMessage("workspaces.chart.stageOrder")}</legend><div class="choice-grid three">
                {#each [{value:"descending",label:workspaceMessage("workspaces.chart.option.largestFirst")},{value:"ascending",label:workspaceMessage("workspaces.chart.option.smallestFirst")},{value:"none",label:workspaceMessage("workspaces.chart.option.dataOrder")}] as item}
                    <button type="button" class:active={config.detail.funnelSort === item.value} aria-pressed={config.detail.funnelSort === item.value} onclick={() => config.detail.funnelSort = item.value as typeof config.detail.funnelSort}>{item.label}</button>
                {/each}
            </div></fieldset>
            <fieldset><legend>{workspaceMessage("workspaces.chart.alignment")}</legend><div class="choice-grid three">
                {#each [{value:"left",label:workspaceMessage("workspaces.chart.option.left")},{value:"center",label:workspaceMessage("settings.center")},{value:"right",label:workspaceMessage("workspaces.chart.option.right")}] as item}
                    <button type="button" class:active={config.detail.funnelAlign === item.value} aria-pressed={config.detail.funnelAlign === item.value} onclick={() => config.detail.funnelAlign = item.value as typeof config.detail.funnelAlign}>{item.label}</button>
                {/each}
            </div></fieldset>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.stageGap")} <output>{config.detail.funnelGap}px</output></span><input type="range" min="0" max="30" bind:value={config.detail.funnelGap} /></label>
        {:else if config.chartType === "gauge"}
            <div class="two-fields"><label>{workspaceMessage("workspaces.chart.minimum")}<input type="number" bind:value={config.detail.gaugeMin} /></label><label>{workspaceMessage("workspaces.chart.maximum")}<input type="number" min={config.detail.gaugeMin + 1} bind:value={config.detail.gaugeMax} /></label></div>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.gaugeRingWidth")} <output>{config.detail.gaugeProgressWidth}px</output></span><input type="range" min="4" max="40" bind:value={config.detail.gaugeProgressWidth} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showNeedle")}</strong><small>{workspaceMessage("workspaces.chart.turnOffToShowTheRingAnd")}</small></span><input type="checkbox" bind:checked={config.detail.gaugeShowPointer} /></label>
        {:else if config.chartType === "treemap"}
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.rectangleGap")} <output>{config.detail.treemapGap}px</output></span><input type="range" min="0" max="16" bind:value={config.detail.treemapGap} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.enableZoomAndPan2")}</strong><small>{workspaceMessage("workspaces.chart.navigateDeeperLevelsOfTheData")}</small></span><input type="checkbox" bind:checked={config.detail.treemapRoam} /></label>
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showHierarchyPath")}</strong><small>{workspaceMessage("workspaces.chart.showTheSelectedLevelAndItsParents")}</small></span><input type="checkbox" bind:checked={config.detail.treemapBreadcrumb} /></label>
        {:else if config.chartType === "sunburst"}
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.centerGap")} <output>{config.detail.sunburstInnerRadius}%</output></span><input type="range" min="0" max="70" bind:value={config.detail.sunburstInnerRadius} /></label>
            <fieldset><legend>{workspaceMessage("workspaces.chart.labelDirection")}</legend><div class="choice-grid three">
                {#each [{value:"radial",label:workspaceMessage("workspaces.chart.option.radial")},{value:"tangential",label:workspaceMessage("workspaces.chart.option.tangential")},{value:"none",label:workspaceMessage("workspaces.chart.option.horizontal")}] as item}
                    <button type="button" class:active={config.detail.sunburstLabelRotate === item.value} aria-pressed={config.detail.sunburstLabelRotate === item.value} onclick={() => config.detail.sunburstLabelRotate = item.value as typeof config.detail.sunburstLabelRotate}>{item.label}</button>
                {/each}
            </div></fieldset>
        {:else if config.chartType === "wordCloud"}
            <fieldset><legend>{workspaceMessage("workspaces.chart.wordCloudShape")}</legend><div class="choice-grid three">
                {#each [{value:"circle",label:workspaceMessage("settings.circle")},{value:"cardioid",label:workspaceMessage("workspaces.chart.option.heart")},{value:"diamond",label:workspaceMessage("workspaces.chart.option.diamond")},{value:"triangle-forward",label:workspaceMessage("workspaces.chart.option.triangle2")},{value:"pentagon",label:workspaceMessage("workspaces.chart.option.pentagon")},{value:"star",label:workspaceMessage("workspaces.chart.option.star")}] as item}
                    <button type="button" class:active={config.detail.wordCloudShape === item.value} aria-pressed={config.detail.wordCloudShape === item.value} onclick={() => config.detail.wordCloudShape = item.value as typeof config.detail.wordCloudShape}>{item.label}</button>
                {/each}
            </div></fieldset>
            <fieldset><legend>{workspaceMessage("workspaces.chart.textDirection")}</legend><div class="choice-grid three">
                {#each [{value:"none",label:workspaceMessage("workspaces.chart.option.allHorizontal")},{value:"rightAngle",label:workspaceMessage("workspaces.chart.option.horizontalAndVertical")},{value:"free",label:workspaceMessage("workspaces.chart.option.freeRotation")}] as item}
                    <button type="button" class:active={config.detail.wordCloudRotation === item.value} aria-pressed={config.detail.wordCloudRotation === item.value} onclick={() => config.detail.wordCloudRotation = item.value as typeof config.detail.wordCloudRotation}>{item.label}</button>
                {/each}
            </div></fieldset>
            <div class="two-ranges"><label class="range-field"><span>{workspaceMessage("workspaces.chart.minimumFontSize")} <output>{config.detail.wordCloudMinSize}px</output></span><input type="range" min="8" max="60" bind:value={config.detail.wordCloudMinSize} /></label><label class="range-field"><span>{workspaceMessage("workspaces.chart.maximumFontSize")} <output>{config.detail.wordCloudMaxSize}px</output></span><input type="range" min="12" max="160" bind:value={config.detail.wordCloudMaxSize} /></label></div>
            <label class="range-field"><span>{workspaceMessage("workspaces.chart.wordSpacing")} <output>{config.detail.wordCloudGap}px</output></span><input type="range" min="2" max="30" bind:value={config.detail.wordCloudGap} /></label>
        {/if}
    </section>

    <section>
        <div class="section-heading"><div><h3>{workspaceMessage("workspaces.chart.colorPreset")}</h3><p>{workspaceMessage("workspaces.chart.chooseAPresetOrCustomizeIndividualColors")}</p></div></div>
        <div class="palette-presets">
            {#each VISUAL_CHART_PALETTE_PRESETS as preset}
                <button type="button" aria-label={workspaceMessage("workspaces.chart.useColors", { value1: workspaceMessage(preset.labelKey) })} onclick={() => applyPalette(preset.colors)}><span class="palette-dots">{#each preset.colors.slice(0, 5) as color}<i style={`--swatch:${color}`}></i>{/each}</span><strong>{workspaceMessage(preset.labelKey)}</strong></button>
            {/each}
        </div>
        <div class="custom-palette"><span>{workspaceMessage("workspaces.chart.seriesColors")}</span><div class="color-list">
            {#each config.appearance.palette as color, index (index)}
                <div class="color-item" style={`--swatch:${color}`}><input type="color" value={color} aria-label={workspaceMessage("workspaces.chart.changeSeriesColor", { value1: String(index + 1) })} oninput={(event) => setPaletteColor(index, event)} /><button type="button" aria-label={workspaceMessage("workspaces.chart.removeSeriesColor", { value1: String(index + 1) })} disabled={config.appearance.palette.length <= 2} onclick={() => removePaletteColor(index)}>×</button></div>
            {/each}
            {#if config.appearance.palette.length < 12}<button type="button" class="add-color" onclick={addPaletteColor}>{workspaceMessage("workspaces.chart.addColor")}</button>{/if}
        </div></div>
    </section>

    <section>
        <div class="section-heading"><div><h3>{workspaceMessage("workspaces.chart.titlesAndText")}</h3><p>{workspaceMessage("workspaces.chart.leaveBlankToHideTheTitle")}</p></div></div>
        <label>{workspaceMessage("workspaces.chart.chartTitle")}<input bind:value={config.appearance.title} /></label>
        <label>{workspaceMessage("workspaces.chart.subtitle")}<input bind:value={config.appearance.subtitle} /></label>
        <label class="range-field"><span>{workspaceMessage("workspaces.chart.textSize")} <output>{config.appearance.fontSize}px</output></span><input type="range" min="9" max="28" bind:value={config.appearance.fontSize} /></label>
        <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.useThemeTextColor")}</strong><small>{workspaceMessage("workspaces.chart.adaptsToLightAndDarkThemes")}</small></span><input type="checkbox" checked={!config.appearance.textColor} onchange={setThemeText} /></label>
        {#if config.appearance.textColor}<label class="color-field"><span>{workspaceMessage("widget.tasks.textColor")}</span><input type="color" bind:value={config.appearance.textColor} /></label>{/if}
    </section>

    <section>
        <div class="section-heading"><div><h3>{workspaceMessage("workspaces.chart.content")}</h3><p>{workspaceMessage("workspaces.chart.chooseWhatAppearsAroundTheChart")}</p></div></div>
        {#if supportsLabels}<label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showDataLabels")}</strong><small>{workspaceMessage("workspaces.chart.showNamesOrValuesNextToThe")}</small></span><input type="checkbox" bind:checked={config.appearance.showLabels} /></label>{/if}
        {#if supportsLegend}
            <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.showLegend")}</strong><small>{workspaceMessage("workspaces.chart.identifyTheDataSeries")}</small></span><input type="checkbox" bind:checked={config.appearance.showLegend} /></label>
            {#if config.appearance.showLegend}<fieldset><legend>{workspaceMessage("workspaces.chart.legendPosition")}</legend><div class="choice-grid four">
                {#each [{value:"top",label:workspaceMessage("workspaces.chart.option.top")},{value:"bottom",label:workspaceMessage("workspaces.chart.option.bottom")},{value:"left",label:workspaceMessage("workspaces.chart.option.left2")},{value:"right",label:workspaceMessage("workspaces.chart.option.right2")}] as item}
                    <button type="button" class:active={config.appearance.legendPosition === item.value} aria-pressed={config.appearance.legendPosition === item.value} onclick={() => config.appearance.legendPosition = item.value as typeof config.appearance.legendPosition}>{item.label}</button>
                {/each}
            </div></fieldset>{/if}
        {/if}
        <label class="switch-row"><span><strong>{workspaceMessage("workspaces.chart.transparentBackground")}</strong><small>{workspaceMessage("workspaces.chart.useTheWidgetSBackground")}</small></span><input type="checkbox" checked={config.appearance.background === "transparent"} onchange={setTransparent} /></label>
        {#if config.appearance.background !== "transparent"}<label class="color-field"><span>{workspaceMessage("mobile.backgroundColor")}</span><input type="color" bind:value={config.appearance.background} /></label>{/if}
    </section>
</div>

<style>
    .style-inspector{display:flex;flex-direction:column;gap:10px}.style-inspector section{padding:14px;border:1px solid color-mix(in srgb,var(--b3-border-color) 76%,transparent);border-radius:12px;background:var(--b3-theme-surface)}.chart-context{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;border-color:color-mix(in srgb,var(--b3-theme-primary) 32%,var(--b3-border-color))!important;background:color-mix(in srgb,var(--b3-theme-primary) 7%,var(--b3-theme-surface))!important}.chart-context div{min-width:0;display:flex;flex-direction:column;gap:3px}.chart-context div>span{font-size:10px;color:var(--b3-theme-primary);font-weight:650}.chart-context strong{font-size:14px}.chart-context p,.section-heading p{margin:0;color:var(--b3-theme-on-surface);font-size:11px;line-height:1.5}.live-badge{flex:0 0 auto;padding:4px 7px;border-radius:999px;background:var(--b3-theme-primary);color:var(--b3-theme-on-primary);font-size:9px}.section-heading{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px}.section-heading h3{margin:0 0 2px;font-size:13px}.style-inspector label{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;color:var(--b3-theme-on-surface);font-size:11px}.style-inspector label:last-child{margin-bottom:0}.style-inspector input:not([type="checkbox"]):not([type="range"]):not([type="color"]){width:100%;min-height:36px;box-sizing:border-box;border:1px solid var(--b3-border-color);border-radius:8px;padding:7px 9px;background:var(--b3-theme-background);color:var(--b3-theme-on-background);font:inherit}.style-inspector fieldset{min-width:0;margin:0 0 12px;padding:0;border:0}.style-inspector legend{margin:0 0 6px;padding:0;color:var(--b3-theme-on-surface);font-size:11px}.choice-grid{display:grid;gap:6px}.choice-grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}.choice-grid.four{grid-template-columns:repeat(4,minmax(0,1fr))}.choice-grid.two-column{grid-template-columns:repeat(2,minmax(0,1fr))}.choice-grid button,.palette-presets button,.add-color{min-height:36px;border:1px solid var(--b3-border-color);border-radius:8px;background:var(--b3-theme-background);color:var(--b3-theme-on-background);font:inherit;font-size:10px;cursor:pointer;transition:border-color .18s ease,background .18s ease,color .18s ease}.choice-grid button:hover,.palette-presets button:hover,.add-color:hover{border-color:color-mix(in srgb,var(--b3-theme-primary) 55%,var(--b3-border-color))}.choice-grid button.active{border-color:var(--b3-theme-primary);background:color-mix(in srgb,var(--b3-theme-primary) 11%,transparent);color:var(--b3-theme-primary);font-weight:650}.range-field>span{display:flex;align-items:center;justify-content:space-between}.range-field output{color:var(--b3-theme-on-background);font-variant-numeric:tabular-nums}.range-field input{width:100%}.switch-row{min-height:42px;flex-direction:row!important;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid color-mix(in srgb,var(--b3-border-color) 55%,transparent)}.switch-row>span{min-width:0;display:flex;flex-direction:column;gap:2px}.switch-row strong{color:var(--b3-theme-on-background);font-size:11px;font-weight:600}.switch-row small{font-size:9px;line-height:1.4}.switch-row input{flex:0 0 auto}.palette-presets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.palette-presets button{display:flex;flex-direction:column;align-items:flex-start;gap:7px;padding:9px}.palette-presets strong{font-size:10px}.palette-dots{width:100%;display:flex;overflow:hidden;border-radius:5px}.palette-dots i{height:12px;flex:1;background:var(--swatch)}.custom-palette{margin-top:13px}.custom-palette>span{display:block;margin-bottom:7px;color:var(--b3-theme-on-surface);font-size:11px}.color-list{display:flex;flex-wrap:wrap;gap:7px}.color-item{position:relative;width:34px;height:34px;border:1px solid var(--b3-border-color);border-radius:9px;background:var(--swatch);overflow:visible}.color-item input{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;opacity:0;cursor:pointer}.color-item button{position:absolute;right:-5px;top:-7px;width:17px;height:17px;padding:0;border:1px solid var(--b3-border-color);border-radius:50%;background:var(--b3-theme-surface);color:var(--b3-theme-on-surface);font-size:12px;line-height:14px;cursor:pointer}.color-item button:disabled{display:none}.add-color{padding:0 9px}.color-field{min-height:42px;flex-direction:row!important;align-items:center;justify-content:space-between}.color-field input{width:48px;height:32px;padding:2px;border:1px solid var(--b3-border-color);border-radius:8px;background:var(--b3-theme-background)}.two-fields,.two-ranges{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.specific-settings{box-shadow:inset 3px 0 0 color-mix(in srgb,var(--b3-theme-primary) 68%,transparent)}button:focus-visible,input:focus-visible{outline:2px solid var(--b3-theme-primary);outline-offset:2px}@media(max-width:720px){.choice-grid.four{grid-template-columns:repeat(2,minmax(0,1fr))}.two-ranges{grid-template-columns:1fr}}
    @media(max-width:720px){.choice-grid button,.palette-presets button,.add-color{min-height:44px}.color-item{width:40px;height:40px}}
    @media(prefers-reduced-motion:reduce){.choice-grid button,.palette-presets button,.add-color{transition:none}}
</style>
