<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount, untrack } from "svelte";
    import { showMessage } from "siyuan";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { ATTRIBUTE_VIEW_SEARCH_LIMIT, lsNotebooks, searchAttributeViewChecked, type AttributeViewSearchResult } from "@/api";
    import { autoMapVisualChartFields, normalizeVisualChartConfig } from "@/features/visual-chart/visual-chart-config";
    import { loadVisualChartDatabaseViews, loadVisualChartData, transformVisualChartData } from "@/features/visual-chart/visual-chart-data";
    import { VISUAL_CHART_TYPE_OPTIONS, type VisualChartConfig, type VisualChartDatabaseView, type VisualChartDataset } from "@/features/visual-chart/visual-chart-types";
    import VisualChartCanvas from "./VisualChartCanvas.svelte";
    import VisualChartStyleInspector from "./VisualChartStyleInspector.svelte";
    const { t: workspaceMessage } = useI18n();

    interface Props {
        initialConfig: VisualChartConfig;
        onSave: (config: VisualChartConfig) => void | Promise<void>;
        onClose: () => void;
    }
    let { initialConfig, onSave, onClose }: Props = $props();
    type Tab = "data" | "mapping" | "style" | "interaction";
    let tab = $state<Tab>("data");
    let config = $state<VisualChartConfig>(untrack(() => normalizeVisualChartConfig(initialConfig)));
    let dataset = $state<VisualChartDataset>({ columns: [], rows: [], sourceLabel: "" });
    let loading = $state(false);
    let saving = $state(false);
    let error = $state("");
    let notebooks = $state<Array<{ id: string; name: string }>>([]);
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    let reloadGeneration = 0;
    let destroyed = false;
    let databaseViews = $state<VisualChartDatabaseView[]>([]);
    let viewsLoading = $state(false);
    let viewsError = $state("");
    let viewsGeneration = 0;
    let viewsTimer: ReturnType<typeof setTimeout> | null = null;
    let searchOpen = $state(false);
    let searchKeyword = $state("");
    let searchResults = $state<AttributeViewSearchResult[]>([]);
    let searchLoading = $state(false);
    let searchError = $state("");
    let searchHasSearched = $state(false);
    let searchGeneration = 0;
    let searchTimer: ReturnType<typeof setTimeout> | null = null;
    let loadedDatabaseInput = "";
    let loadedDatabaseAvID = "";
    const selectedDatabaseView = $derived(databaseViews.find((view) => view.id === config.source.databaseViewId));
    let mappedChartType = untrack(() => config.chartType);
    const previewConfig = $derived(normalizeVisualChartConfig(config));
    const previewData = $derived(transformVisualChartData(dataset, previewConfig));
    const sourceSignature = $derived(JSON.stringify({ source: config.source, documentLimit: config.transform.limit }));
    const simpleMapping = $derived(["pie", "donut", "funnel", "gauge", "treemap", "sunburst", "wordCloud"].includes(config.chartType));
    const zoomSupported = $derived(["line", "area", "bar", "horizontalBar", "scatter", "heatmap"].includes(config.chartType));

    function autoMap(force = false): void {
        autoMapVisualChartFields(config, dataset, force);
    }

    async function reload(forceMap = false): Promise<void> {
        if (destroyed) return;
        const generation = ++reloadGeneration;
        loading = true;
        error = "";
        try {
            const requestedConfig = normalizeVisualChartConfig(config);
            const result = await loadVisualChartData(requestedConfig);
            if (generation !== reloadGeneration) return;
            dataset = result;
            loadedDatabaseInput = requestedConfig.source.type === "database" ? requestedConfig.source.databaseId : "";
            loadedDatabaseAvID = result.resolvedDatabaseId || "";
            autoMap(forceMap);
        } catch (reason) {
            if (generation !== reloadGeneration) return;
            dataset = { columns: [], rows: [], sourceLabel: "" };
            error = reason instanceof Error ? reason.message : workspaceMessage("workspaces.chart.couldNotReadData");
        } finally {
            if (generation === reloadGeneration) loading = false;
        }
    }

    async function reloadViews(input: string): Promise<void> {
        const generation = ++viewsGeneration;
        viewsLoading = true;
        viewsError = "";
        databaseViews = [];
        try {
            const result = await loadVisualChartDatabaseViews(input, (avID) => {
                if (destroyed || generation !== viewsGeneration) return;
                loadedDatabaseInput = input.trim();
                loadedDatabaseAvID = avID;
            });
            if (destroyed || generation !== viewsGeneration) return;
            databaseViews = result;
        } catch (reason) {
            if (destroyed || generation !== viewsGeneration) return;
            viewsError = reason instanceof Error ? reason.message : workspaceMessage("workspaces.chart.viewLoadFailed");
        } finally {
            if (!destroyed && generation === viewsGeneration) viewsLoading = false;
        }
    }

    function closeSearch(): void {
        searchOpen = false;
        searchGeneration += 1;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = null;
        searchKeyword = "";
        searchResults = [];
        searchLoading = false;
        searchError = "";
        searchHasSearched = false;
    }

    async function searchDatabases(keyword: string): Promise<void> {
        if (destroyed || !searchOpen || config.source.type !== "database" || Array.from(keyword.trim()).length < 2) return;
        const generation = ++searchGeneration;
        searchLoading = true;
        searchError = "";
        try {
            const input = config.source.databaseId.trim();
            // Only pass context whose identity has already been resolved by an existing loader.
            const context = input === loadedDatabaseInput && loadedDatabaseAvID
                ? { avID: loadedDatabaseAvID, ...(input === loadedDatabaseAvID ? {} : { blockID: input }) } : {};
            const result = await searchAttributeViewChecked(keyword, context);
            if (destroyed || generation !== searchGeneration) return;
            searchResults = result;
            searchHasSearched = true;
        } catch (reason) {
            if (destroyed || generation !== searchGeneration) return;
            searchResults = [];
            searchError = reason instanceof Error ? reason.message : workspaceMessage("workspaces.chart.searchFailed");
        } finally {
            if (!destroyed && generation === searchGeneration) searchLoading = false;
        }
    }

    function selectDatabase(result: AttributeViewSearchResult): void {
        if (destroyed || !searchOpen || config.source.type !== "database" || !searchResults.includes(result)) return;
        const input = config.source.databaseId.trim();
        const sameDatabase = input === result.blockID || input === result.avID
            || (input === loadedDatabaseInput && loadedDatabaseAvID === result.avID);
        const next = result.blockID || result.avID;
        if (!sameDatabase) config.source.databaseViewId = "";
        config.source.databaseId = next;
        closeSearch();
        // A selection of the same ID still refreshes renamed/deleted views and the preview.
        if (input === next) { void reloadViews(next); void reload(false); }
    }

    async function save(): Promise<void> {
        saving = true;
        try {
            await onSave(normalizeVisualChartConfig(config));
            showMessage(workspaceMessage("workspaces.chart.chartSaved"), 2200, "info");
            onClose();
        } catch (reason) {
            showMessage(reason instanceof Error ? reason.message : workspaceMessage("workspaces.chart.couldNotSaveChart"), 4000, "error");
        } finally { saving = false; }
    }

    onMount(() => {
        void lsNotebooks().then((result) => { if (!destroyed) notebooks = result.notebooks.map((item) => ({ id: item.id, name: item.name })); }).catch(() => {});
    });

    $effect(() => {
        sourceSignature;
        // Invalidate in-flight previews immediately, including the debounce window.
        reloadGeneration += 1;
        if (reloadTimer) clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => void reload(false), 450);
        return () => {
            if (reloadTimer) clearTimeout(reloadTimer);
            reloadTimer = null;
        };
    });

    $effect(() => {
        const input = config.source.type === "database" ? config.source.databaseId.trim() : "";
        viewsGeneration += 1;
        databaseViews = [];
        viewsError = "";
        viewsLoading = false;
        if (viewsTimer) clearTimeout(viewsTimer);
        if (input) {
            if (/^[0-9]{14}-[a-z0-9]{7}$/.test(input)) {
                viewsLoading = true;
                viewsTimer = setTimeout(() => void reloadViews(input), 450);
            } else viewsError = workspaceMessage("workspaces.chart.invalidDatabaseId");
        }
        return () => { if (viewsTimer) clearTimeout(viewsTimer); viewsTimer = null; };
    });

    $effect(() => {
        const nextChartType = config.chartType;
        if (nextChartType === mappedChartType) return;
        mappedChartType = nextChartType;
        untrack(() => autoMap(true));
    });

    $effect(() => {
        const active = searchOpen && config.source.type === "database";
        const keyword = searchKeyword.trim();
        config.source.databaseId;
        searchGeneration += 1;
        searchResults = [];
        searchError = "";
        searchHasSearched = false;
        searchLoading = false;
        if (searchTimer) clearTimeout(searchTimer);
        if (active && Array.from(keyword).length >= 2) {
            searchLoading = true;
            searchTimer = setTimeout(() => void searchDatabases(keyword), 450);
        }
        return () => { if (searchTimer) clearTimeout(searchTimer); searchTimer = null; };
    });

    onDestroy(() => {
        destroyed = true;
        reloadGeneration += 1;
        viewsGeneration += 1;
        searchGeneration += 1;
        if (reloadTimer) clearTimeout(reloadTimer);
        if (viewsTimer) clearTimeout(viewsTimer);
        if (searchTimer) clearTimeout(searchTimer);
    });
</script>

<div class="chart-studio">
    <header>
        <div class="heading"><span>VISUAL CHART STUDIO</span><h2>{workspaceMessage("workspaces.chart.chartWorkspace")}</h2><p>{workspaceMessage("workspaces.chart.connectDataMapFieldsAndPreviewThe")}</p></div>
        <div class="header-actions"><button type="button" class="primary" onclick={save} disabled={saving}>{saving ? workspaceMessage("widget.common.saving") : workspaceMessage("workspaces.chart.saveChart")}</button><button type="button" class="icon" aria-label={workspaceMessage("workspaces.chart.closeChartWorkspace")} onclick={onClose}><SiyuanIcon name="close" size={18} /></button></div>
    </header>

    <div class="studio-body">
        <aside class="chart-picker" aria-label={workspaceMessage("workspaces.chart.chartType")}>
            <strong>{workspaceMessage("workspaces.chart.chartType")}</strong>
            <div class="chart-types">
                {#each VISUAL_CHART_TYPE_OPTIONS as item (item.value)}
                    <button class:active={config.chartType === item.value} type="button" onclick={() => config.chartType = item.value}><span>{workspaceMessage(item.labelKey)}</span><small>{workspaceMessage(item.groupKey)}</small></button>
                {/each}
            </div>
        </aside>

        <main class="preview-panel">
            <div class="preview-meta"><div><strong>{config.appearance.title || workspaceMessage("workspaces.chart.untitledChart")}</strong><span>{dataset.sourceLabel || workspaceMessage("workspaces.chart.waitingForData")} · {previewData.rows.length} {workspaceMessage("widget.common.rows")}</span></div><button type="button" onclick={() => autoMap(true)}>{workspaceMessage("workspaces.chart.mapFieldsAutomatically")}</button></div>
            <div class="preview-stage">
                {#if loading}<div class="state">{workspaceMessage("workspaces.chart.readingAndAnalyzingData")}</div>
                {:else if error}<div class="state error"><strong>{workspaceMessage("workspaces.chart.couldNotDisplayData")}</strong><span>{error}</span><button type="button" onclick={() => reload(false)}>{workspaceMessage("common.retry")}</button></div>
                {:else if !previewData.rows.length}<div class="state"><strong>{workspaceMessage("workspaces.chart.noDataToPlot")}</strong><span>{workspaceMessage("workspaces.chart.checkTheDataSourceOrQueryChanges")}</span></div>
                {:else}<VisualChartCanvas config={previewConfig} dataset={previewData} />{/if}
            </div>
        </main>

        <aside class="inspector">
            <nav aria-label={workspaceMessage("workspaces.chart.chartSettings")}><button class:active={tab === "data"} onclick={() => tab = "data"}>{workspaceMessage("workspaces.chart.data")}</button><button class:active={tab === "mapping"} onclick={() => tab = "mapping"}>{workspaceMessage("workspaces.chart.fields")}</button><button class:active={tab === "style"} onclick={() => tab = "style"}>{workspaceMessage("workspaces.chart.appearance")}</button><button class:active={tab === "interaction"} onclick={() => tab = "interaction"}>{workspaceMessage("workspaces.chart.updates")}</button></nav>
            <div class="settings-scroll">
                {#if tab === "data"}
                    <section><h3>{workspaceMessage("settings.source")}</h3><div class="source-grid">
                        {#each [{value:"database",label:workspaceMessage("workspaces.chart.option.siyuanDatabase")},{value:"sql",label:workspaceMessage("workspaces.chart.option.sqlResult")},{value:"documents",label:workspaceMessage("workspaces.chart.option.documentInformation")},{value:"tags",label:workspaceMessage("workspaces.chart.option.noteTags")},{value:"manual",label:workspaceMessage("workspaces.chart.option.manualData")}] as source}
                            <button class:active={config.source.type === source.value} type="button" onclick={() => config.source.type = source.value as any}>{source.label}</button>
                        {/each}
                    </div></section>
                    {#if config.source.type === "database"}<section>
                        <label>{workspaceMessage("workspaces.chart.databaseBlockOrAttributeViewId")}<input bind:value={config.source.databaseId} placeholder={workspaceMessage("workspaces.chart.pasteADatabaseBlockIdToResolve")} /></label>
                        <p class="hint">{workspaceMessage("workspaces.chart.aDatabaseBlockIdKeepsTheCurrent")}</p>
                        <button class="search-button" type="button" aria-expanded={searchOpen} onclick={() => searchOpen ? closeSearch() : searchOpen = true}>{workspaceMessage("workspaces.chart.searchDatabases")}</button>
                        {#if searchOpen}<div class="database-search" role="region" aria-label={workspaceMessage("workspaces.chart.searchDatabases")}>
                            <div class="search-header"><strong>{workspaceMessage("workspaces.chart.searchByName")}</strong><button class="search-button" type="button" onclick={closeSearch}>{workspaceMessage("workspaces.chart.closeSearch")}</button></div>
                            <label>{workspaceMessage("workspaces.chart.searchTerm")}<input bind:value={searchKeyword} placeholder={workspaceMessage("workspaces.chart.enterAtLeast2Characters")} onkeydown={(event) => { if (event.key === "Escape") closeSearch(); }} /></label>
                            <div aria-live="polite" aria-busy={searchLoading}>
                                {#if searchLoading}<p class="hint">{workspaceMessage("workspaces.chart.searchingDatabases")}</p>
                                {:else if searchError}<p class="hint">{searchError}</p><p class="hint">{workspaceMessage("workspaces.chart.checkTheKernelConnectionSignInAnd")}</p><button class="search-button" type="button" onclick={() => searchDatabases(searchKeyword.trim())}>{workspaceMessage("workspaces.chart.retrySearch")}</button>
                                {:else if searchHasSearched && !searchResults.length}<p class="hint">{workspaceMessage("workspaces.chart.noAccessibleDatabasesMatchEncryptedOrRestricted")}</p>
                                {:else if Array.from(searchKeyword.trim()).length < 2}<p class="hint">{workspaceMessage("workspaces.chart.enterAtLeast2CharactersToSearch")}</p>{/if}
                            </div>
                            {#if searchResults.length}<ul class="search-results">
                                {#each searchResults as result (result.avID)}<li><div><strong>{result.avName || workspaceMessage("workspaces.chart.untitledDatabase")}</strong><span>{result.hPath || workspaceMessage("workspaces.chart.documentPathUnavailable")}</span></div><button class="search-button" type="button" aria-label={workspaceMessage("workspaces.chart.chooseDatabase", { value1: result.avName || workspaceMessage("workspaces.chart.untitledDatabase") })} onclick={() => selectDatabase(result)}>{workspaceMessage("workspaces.countdown.select")}</button></li>{/each}
                            </ul>{/if}
                            {#if searchResults.length === ATTRIBUTE_VIEW_SEARCH_LIMIT}<p class="hint">{workspaceMessage("workspaces.chart.showingUpTo12DatabasesEnterA")}</p>{/if}
                        </div>{/if}
                        <label>{workspaceMessage("workspaces.chart.databaseView")}<select aria-label={workspaceMessage("workspaces.chart.databaseView")} bind:value={config.source.databaseViewId} disabled={viewsLoading || !databaseViews.length}>
                            <option value="">{workspaceMessage("workspaces.chart.automaticCurrentOrDefaultView")}</option>
                            {#if config.source.databaseViewId && !selectedDatabaseView}<option value={config.source.databaseViewId} disabled>{workspaceMessage("workspaces.chart.savedView")} {config.source.databaseViewId}</option>{/if}
                            {#each databaseViews as view (view.id)}<option value={view.id} disabled={!!view.unsupportedReason}>{view.name} · {view.typeLabel}{view.unsupportedReason ? workspaceMessage("workspaces.chart.unsupported") : ""}</option>{/each}
                        </select></label>
                        <div aria-live="polite">
                            {#if viewsLoading}<p class="hint">{workspaceMessage("workspaces.chart.loadingDatabaseViews")}</p>
                            {:else if viewsError}<p class="hint">{viewsError}</p><button type="button" onclick={() => reloadViews(config.source.databaseId)}>{workspaceMessage("workspaces.chart.retryLoadingViews")}</button>
                            {:else if !config.source.databaseId.trim()}<p class="hint">{workspaceMessage("workspaces.chart.enterADatabaseIdToLoadAvailable")}</p>
                            {:else if config.source.databaseViewId && !selectedDatabaseView}<p class="hint">{workspaceMessage("workspaces.chart.theSavedViewIsUnavailableChooseAnother")}</p>
                            {:else if selectedDatabaseView?.unsupportedReason}<p class="hint">{selectedDatabaseView.unsupportedReason}</p>{/if}
                        </div>
                        {#if databaseViews.some((view) => view.unsupportedReason)}<p class="hint">{workspaceMessage("workspaces.chart.supportsUngroupedTablesAndListsCalendarsRead")}</p>{/if}
                    </section>
                    {:else if config.source.type === "sql"}<section><label>{workspaceMessage("widget.sql.title")}<textarea bind:value={config.source.sql} rows="9" spellcheck="false"></textarea></label><p class="hint">{workspaceMessage("workspaces.chart.mapAnyColumnInTheQueryResults")}</p></section>
                    {:else if config.source.type === "documents"}<section><label>{workspaceMessage("workspaces.chart.limitToNotebooks")}<select multiple bind:value={config.source.notebookIds}>{#each notebooks as notebook}<option value={notebook.id}>{notebook.name}</option>{/each}</select></label><label>{workspaceMessage("workspaces.chart.titleKeyword")}<input bind:value={config.source.documentKeyword} placeholder={workspaceMessage("workspaces.chart.leaveBlankForAllDocuments")} /></label><label>{workspaceMessage("workspaces.review.sort")}<select bind:value={config.source.documentSort}><option value="updated">{workspaceMessage("workspaces.review.recentlyUpdated")}</option><option value="created">{workspaceMessage("workspaces.chart.recentlyCreated")}</option><option value="title">{workspaceMessage("widget.viz.heading")}</option></select></label></section>
                    {:else if config.source.type === "tags"}<section><p class="hint">{workspaceMessage("workspaces.chart.readSiyuanTagNamesAndReferenceCounts")}</p></section>
                    {:else}<section><label>{workspaceMessage("workspaces.chart.jsonOrCsv")}<textarea bind:value={config.source.manualData} rows="12" spellcheck="false"></textarea></label><p class="hint">{workspaceMessage("workspaces.chart.useAnArrayOfObjectsATwo")}</p></section>{/if}
                    <section class="live-hint"><strong>{workspaceMessage("workspaces.chart.livePreviewIsOn")}</strong><span>{workspaceMessage("workspaces.chart.changingTheSourceReloadsTheDataAnd")}</span></section>
                {:else if tab === "mapping"}
                    <section><h3>{workspaceMessage((VISUAL_CHART_TYPE_OPTIONS.find((item) => item.value === config.chartType) || VISUAL_CHART_TYPE_OPTIONS[0]).labelKey)} {workspaceMessage("workspaces.chart.requiredFields")}</h3>{#if !dataset.columns.length}<p class="hint">{workspaceMessage("workspaces.chart.loadASourceInDataFirst")}</p>{:else if config.chartType === "progress"}
                        <label>{workspaceMessage("workspaces.chart.itemNameField")}<select bind:value={config.mapping.name}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.currentValueField")}<select bind:value={config.mapping.value}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.targetValueField")}<select bind:value={config.mapping.secondaryValue}><option value="">{workspaceMessage("workspaces.chart.useAFixedTarget")}</option>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <p class="hint">{workspaceMessage("workspaces.chart.withNoTargetFieldUseTheFixed")}</p>
                    {:else if simpleMapping}
                        <label>{workspaceMessage("workspaces.chart.nameField")}<select bind:value={config.mapping.name}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.valueField")}<select bind:value={config.mapping.value}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        {#if config.chartType === "gauge"}<p class="hint">{workspaceMessage("workspaces.chart.theGaugeUsesTheFirstRowChange")}</p>{:else if config.chartType === "treemap" || config.chartType === "sunburst"}<p class="hint">{workspaceMessage("workspaces.chart.useToSeparateLevelsInAName")}</p>{/if}
                    {:else if config.chartType === "scatter"}
                        <label>{workspaceMessage("workspaces.chart.xValueField")}<select bind:value={config.mapping.category}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.yValueField")}<select multiple bind:value={config.mapping.values}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.pointNameField")}<select bind:value={config.mapping.name}><option value="">{workspaceMessage("workspaces.chart.hideNames")}</option>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                    {:else if config.chartType === "heatmap"}
                        <label>{workspaceMessage("workspaces.chart.horizontalCategoryField")}<select bind:value={config.mapping.category}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.verticalCategoryField")}<select bind:value={config.mapping.secondaryValue}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.colorValueField")}<select bind:value={config.mapping.value}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                    {:else if config.chartType === "radar"}
                        <label>{workspaceMessage("workspaces.chart.comparisonItemField")}<select bind:value={config.mapping.category}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.metricsToCompare")}<select multiple bind:value={config.mapping.values}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                    {:else}
                        <label>{workspaceMessage("workspaces.chart.xCategoryField")}<select bind:value={config.mapping.category}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                        <label>{workspaceMessage("workspaces.chart.valuesToPlot")}<select multiple bind:value={config.mapping.values}>{#each dataset.columns as column}<option value={column}>{column}</option>{/each}</select></label>
                    {/if}</section>
                    <section><h3>{workspaceMessage("workspaces.chart.dataProcessing")}</h3><label>{workspaceMessage("workspaces.chart.aggregation")}<select bind:value={config.transform.aggregate}><option value="none">{workspaceMessage("workspaces.chart.none")}</option><option value="count">{workspaceMessage("workspaces.chart.count")}</option><option value="sum">{workspaceMessage("workspaces.chart.sum")}</option><option value="average">{workspaceMessage("workspaces.chart.average")}</option><option value="min">{workspaceMessage("workspaces.chart.minimum")}</option><option value="max">{workspaceMessage("workspaces.chart.maximum")}</option></select></label><label>{workspaceMessage("workspaces.review.sort")}<select bind:value={config.transform.sort}><option value="none">{workspaceMessage("workspaces.chart.originalOrder")}</option><option value="categoryAsc">{workspaceMessage("workspaces.chart.categoryAscending")}</option><option value="categoryDesc">{workspaceMessage("workspaces.chart.categoryDescending")}</option><option value="valueAsc">{workspaceMessage("workspaces.chart.valueAscending")}</option><option value="valueDesc">{workspaceMessage("workspaces.chart.valueDescending")}</option></select></label><label>{workspaceMessage("workspaces.chart.itemLimit")}<input type="number" min="1" max="5000" bind:value={config.transform.limit} /></label><label class="check"><input type="checkbox" bind:checked={config.transform.emptyAsZero} />{workspaceMessage("workspaces.chart.treatEmptyValuesAsZero")}</label></section>
                {:else if tab === "style"}
                    <VisualChartStyleInspector bind:config />
                {:else}
                    <section><h3>{workspaceMessage("workspaces.chart.automaticRefresh")}</h3><label>{workspaceMessage("workspaces.chart.refreshIntervalS")}<input type="number" min="0" max="3600" bind:value={config.source.refreshSeconds} /></label><p class="hint">{workspaceMessage("workspaces.chart.setTo0ToStopRefreshDatabase")}</p></section>
                    <section><h3>{workspaceMessage("workspaces.chart.interaction")}</h3><label class="check"><input type="checkbox" bind:checked={config.interaction.animation} />{workspaceMessage("workspaces.chart.animateChartTransitions")}</label>{#if config.interaction.animation}<label>{workspaceMessage("workspaces.chart.animationSpeed")}<input type="range" min="150" max="1800" step="50" bind:value={config.interaction.animationDuration} /><output>{config.interaction.animationDuration <= 400 ? workspaceMessage("workspaces.chart.fast") : config.interaction.animationDuration <= 900 ? workspaceMessage("workspaces.chart.normal") : workspaceMessage("workspaces.chart.slow")}</output></label>{/if}<label class="check"><input type="checkbox" bind:checked={config.interaction.tooltip} />{workspaceMessage("workspaces.chart.showValuesOnHover")}</label>{#if zoomSupported}<label class="check"><input type="checkbox" bind:checked={config.interaction.dataZoom} />{workspaceMessage("workspaces.chart.enableZoomAndPan")}</label>{/if}<label class="check"><input type="checkbox" bind:checked={config.interaction.toolbox} />{workspaceMessage("workspaces.chart.showToolsSuchAsSaveImage")}</label></section>
                {/if}
            </div>
        </aside>
    </div>
</div>

<style>
    .search-button{border:1px solid var(--b3-border-color);border-radius:7px;padding:7px 9px;background:var(--b3-theme-background);font-size:11px;min-height:32px}.search-button:hover{background:var(--b3-list-hover)}.search-button:focus-visible{outline:2px solid var(--b3-theme-primary);outline-offset:2px}.database-search{margin:10px 0;padding:10px;border:1px solid var(--b3-border-color);border-radius:8px}.search-header{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;font-size:11px}.search-results{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.search-results li{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--b3-border-color)}.search-results li>div{min-width:0;flex:1;overflow-wrap:anywhere}.search-results strong,.search-results span{display:block;font-size:11px;line-height:1.5}.search-results span{font-size:10px;color:var(--b3-theme-on-surface)}.search-results .search-button{flex-shrink:0}.database-search .hint{margin:8px 0}.database-search input:focus-visible{outline:2px solid var(--b3-theme-primary);outline-offset:2px}@media(max-width:720px){.search-button{min-height:44px}}
    .chart-studio{width:100%;height:100%;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--b3-theme-background);color:var(--b3-theme-on-background);overflow:hidden}.chart-studio>header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:17px 22px;border-bottom:1px solid var(--b3-border-color);background:color-mix(in srgb,var(--b3-theme-surface) 82%,transparent)}.heading{min-width:0}.heading>span{display:block;font-size:9px;letter-spacing:.14em;color:var(--b3-theme-primary);font-weight:700}.heading h2{margin:2px 0 1px;font-size:20px;letter-spacing:-.025em}.heading p{margin:0;font-size:11px;color:var(--b3-theme-on-surface)}.header-actions{display:flex;align-items:center;gap:7px}.header-actions button{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.studio-body{min-height:0;flex:1;display:grid;grid-template-columns:170px minmax(320px,1fr) 330px}.chart-picker,.inspector{min-height:0;background:var(--b3-theme-surface)}.chart-picker{padding:16px 12px;border-right:1px solid var(--b3-border-color);overflow:auto}.chart-picker>strong{display:block;margin:0 6px 10px;font-size:11px;color:var(--b3-theme-on-surface)}.chart-types{display:grid;grid-template-columns:1fr;gap:4px}.chart-types button{display:flex;align-items:center;justify-content:space-between;padding:8px 9px;border:1px solid transparent;border-radius:8px;background:transparent;text-align:left}.chart-types button:hover{background:var(--b3-list-hover)}.chart-types button.active{border-color:color-mix(in srgb,var(--b3-theme-primary) 38%,transparent);background:color-mix(in srgb,var(--b3-theme-primary) 10%,transparent);color:var(--b3-theme-primary)}.chart-types span{font-size:12px}.chart-types small{font-size:9px;opacity:.55}.preview-panel{min-width:0;min-height:0;display:flex;flex-direction:column;padding:16px;background:color-mix(in srgb,var(--b3-theme-surface) 45%,var(--b3-theme-background))}.preview-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 2px 10px}.preview-meta>div{min-width:0;display:flex;flex-direction:column}.preview-meta strong{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.preview-meta span{font-size:10px;color:var(--b3-theme-on-surface)}.preview-meta button{border:0;background:transparent;color:var(--b3-theme-primary);font-size:11px}.preview-stage{position:relative;min-height:0;flex:1;border:1px solid var(--b3-border-color);border-radius:14px;background:var(--b3-theme-surface);overflow:hidden;box-shadow:0 14px 32px rgba(31,42,68,.06)}.state{width:100%;height:100%;min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;text-align:center;color:var(--b3-theme-on-surface);font-size:12px}.state strong{color:var(--b3-theme-on-background);font-size:14px}.state button{margin-top:6px}.state.error strong{color:var(--b3-theme-error)}.inspector{display:flex;flex-direction:column;border-left:1px solid var(--b3-border-color)}.inspector nav{display:grid;grid-template-columns:repeat(4,1fr);gap:2px;padding:10px 10px 0;border-bottom:1px solid var(--b3-border-color)}.inspector nav button{border:0;border-radius:7px 7px 0 0;padding:8px 2px;background:transparent;color:var(--b3-theme-on-surface);font-size:11px}.inspector nav button.active{color:var(--b3-theme-primary);background:color-mix(in srgb,var(--b3-theme-primary) 9%,transparent);font-weight:650}.settings-scroll{min-height:0;overflow:auto;padding:12px}.settings-scroll section{padding:12px;border:1px solid color-mix(in srgb,var(--b3-border-color) 72%,transparent);border-radius:10px;margin-bottom:10px}.settings-scroll h3{margin:0 0 10px;font-size:12px}.settings-scroll label{position:relative;display:flex;flex-direction:column;gap:5px;margin:0 0 10px;font-size:10px;color:var(--b3-theme-on-surface)}.settings-scroll label:last-child{margin-bottom:0}.settings-scroll input:not([type="checkbox"]):not([type="range"]),.settings-scroll select,.settings-scroll textarea{width:100%;box-sizing:border-box;border:1px solid var(--b3-border-color);border-radius:7px;padding:7px 8px;background:var(--b3-theme-background);color:var(--b3-theme-on-background);font:inherit;font-size:11px}.settings-scroll textarea{resize:vertical;line-height:1.55;font-family:var(--b3-font-family-code,monospace)}.settings-scroll select[multiple]{min-height:78px}.settings-scroll .check{flex-direction:row;align-items:center;color:var(--b3-theme-on-background);font-size:11px}.settings-scroll input[type="checkbox"]{margin:0}.settings-scroll input[type="range"]{width:calc(100% - 50px)}.settings-scroll output{position:absolute;right:0;bottom:1px;font-size:10px}.hint{margin:-3px 0 10px;font-size:10px;line-height:1.45;color:var(--b3-theme-on-surface)}.source-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}.source-grid button{padding:8px 5px;border:1px solid var(--b3-border-color);border-radius:8px;background:var(--b3-theme-background);color:inherit;font-size:10px}.source-grid button.active{border-color:var(--b3-theme-primary);color:var(--b3-theme-primary);background:color-mix(in srgb,var(--b3-theme-primary) 8%,transparent)}.live-hint{display:flex;flex-direction:column;gap:4px;border-color:color-mix(in srgb,var(--b3-theme-primary) 24%,var(--b3-border-color))!important;background:color-mix(in srgb,var(--b3-theme-primary) 6%,transparent)}.live-hint strong{font-size:11px;color:var(--b3-theme-primary)}.live-hint span{font-size:10px;line-height:1.5;color:var(--b3-theme-on-surface)}button{font:inherit;cursor:pointer;color:inherit}.primary,.icon,.state button{border:1px solid var(--b3-border-color);border-radius:8px;padding:8px 12px;background:var(--b3-theme-surface)}.primary{border-color:var(--b3-theme-primary);background:var(--b3-theme-primary);color:var(--b3-theme-on-primary)}.icon{width:36px;padding:8px;justify-content:center}.primary:disabled{opacity:.55;cursor:wait}@media(max-width:900px){.studio-body{grid-template-columns:128px minmax(280px,1fr) 290px}.chart-picker{padding-inline:8px}.chart-types small{display:none}}@media(max-width:720px){.chart-studio>header{padding:12px}.heading p{display:none!important}.studio-body{display:flex;flex-direction:column;overflow:auto}.chart-picker{flex:0 0 auto;border:0;border-bottom:1px solid var(--b3-border-color);overflow:visible}.chart-picker>strong{display:none}.chart-types{display:flex;overflow:auto}.chart-types button{flex:0 0 auto}.preview-panel{flex:0 0 330px}.inspector{flex:0 0 520px;border-left:0;border-top:1px solid var(--b3-border-color)}.settings-scroll{overflow:visible}.header-actions .primary{padding-inline:10px}}
    @media(max-width:720px){.header-actions .icon{width:44px;height:44px}}
</style>
