<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy } from "svelte";
    import { showMessage } from "siyuan";
    import { pickWorkspaceImage } from "@/homepage/utils/workspaceImage";
    import { appendPicAsset, MAX_PIC_ASSETS, type PicSourceMode as PicCaroSourceMode } from "./picCaroData";
    import DirectoryPathSetting from "../../shared/DirectoryPathSetting.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled: boolean;
        PicSourceMode?: PicCaroSourceMode;
        PicAssetPaths?: string[];
        sourceError?: string;
        PicFolderPath?: string; // 图片文件夹路径
        PicAutoPlay?: boolean; // 是否自动播放
        PicInterval?: number; // 切换间隔（秒）
        PicNavigation?: boolean; // 是否显示导航按钮
        PicPagination?: boolean; // 是否显示分页按钮
        PicPaginationType?: string; // 分页按钮类型
        PicPaginationDyBu?: boolean; // 动态分页圆点
        PicPaginationPrOp?: boolean; // 分页进度条是否反方向
        PicEffect?: string; // 切换效果
        PicSlidesPerView?: string; // 每页显示的图片数量
        PicRandomSwitch?: boolean; // 是否随机切换
    }

    let {
        advancedEnabled,
        PicSourceMode = $bindable("localFolder"),
        PicAssetPaths = $bindable([]),
        sourceError = "",
        PicFolderPath = $bindable(""),
        PicAutoPlay = $bindable(false),
        PicInterval = $bindable(3),
        PicNavigation = $bindable(false),
        PicPagination = $bindable(false),
        PicPaginationType = $bindable("bullets"),
        PicPaginationDyBu = $bindable(false),
        PicPaginationPrOp = $bindable(false),
        PicEffect = $bindable("slide"),
        PicSlidesPerView = $bindable("1"),
        PicRandomSwitch = $bindable(false)
    }: Props = $props();

    let picking = $state(false);
    let alive = true;
    let selectionRevision = 0;
    onDestroy(() => { alive = false; });
    function cancelPendingSelection(): void { selectionRevision++; }
    $effect(() => { if (!advancedEnabled) cancelPendingSelection(); });

    async function addImage(): Promise<void> {
        if (!alive || picking || sourceError || !advancedEnabled || PicSourceMode !== "workspaceAssets") return;
        if (PicAssetPaths.length >= MAX_PIC_ASSETS) { showMessage(widgetMessage("widget.media.youCanAddUpTo100ImagesFrom"), 3000); return; }
        picking = true;
        const revision = selectionRevision;
        try {
            const url = await pickWorkspaceImage();
            if (!alive || revision !== selectionRevision || sourceError || !advancedEnabled || PicSourceMode !== "workspaceAssets" || url === null) return;
            const next = appendPicAsset(PicAssetPaths, url);
            if (next === PicAssetPaths) showMessage(widgetMessage("widget.media.thisImageIsAlreadyInTheList"), 3000);
            else PicAssetPaths = next;
        } catch {
            if (alive && revision === selectionRevision && advancedEnabled && PicSourceMode === "workspaceAssets") {
                showMessage(widgetMessage("widget.media.couldNotAddTheImageCheckTheAsset"), 5000, "error");
            }
        } finally { if (alive) picking = false; }
    }

    function removeImage(index: number): void {
        if (!alive || sourceError || !advancedEnabled) return;
        PicAssetPaths = PicAssetPaths.filter((_, current) => current !== index);
    }

    function moveImage(index: number, offset: number): void {
        if (!alive || sourceError || !advancedEnabled) return;
        const next = [...PicAssetPaths], target = index + offset;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        PicAssetPaths = next;
    }
</script>

<div class="pic-caro-settings">
    {#if advancedEnabled}
        <SettingSection title={widgetMessage("settings.imageSource")}>
            <SettingRow title={widgetMessage("settings.imageSource")} description={widgetMessage("widget.media.localFoldersRequireTheDesktopAppSiyuanAssets")}>
                <select class="control-md" bind:value={PicSourceMode} onchange={cancelPendingSelection} disabled={Boolean(sourceError)}>
                    <option value="localFolder">{widgetMessage("widget.media.localPictureFolder")}</option>
                    <option value="workspaceAssets">{widgetMessage("widget.media.siyuanAssets")}</option>
                </select>
            </SettingRow>
            {#if sourceError}
                <p class="ft__error" role="alert">{sourceError}{widgetMessage("widget.media.checkTheWidgetSettingsBeforeSavingAgain")}</p>
            {/if}
        </SettingSection>
        {#if !sourceError && PicSourceMode === "localFolder"}
        <DirectoryPathSetting
            sectionTitle={widgetMessage("widget.media.imagePath")}
            rowTitle={widgetMessage("widget.media.folderPath")}
            bind:path={PicFolderPath}
            placeholder={widgetMessage("widget.media.chooseAnImageFolder2")}
            buttonTitle={widgetMessage("widget.media.chooseImageFolder")}
        />
        {:else if !sourceError}
            <SettingSection title={widgetMessage("widget.media.siyuanAssets")}>
                <SettingRow title={widgetMessage("widget.media.images", { value1: String(PicAssetPaths.length), value2: String(MAX_PIC_ASSETS) })} description={widgetMessage("widget.media.chooseExistingAssetsOneAtATimeRemoving")}>
                    <button type="button" class="b3-button b3-button--outline" disabled={picking}
                        aria-busy={picking} onclick={addImage}>{picking ? widgetMessage("settings.choosing") : widgetMessage("widget.media.addImage")}</button>
                </SettingRow>
                {#if PicAssetPaths.length >= MAX_PIC_ASSETS}<p role="status">{widgetMessage("widget.media.removeAnImageBeforeAddingMoreTheList")}</p>{/if}
                {#each PicAssetPaths as path, index (path)}
                    <div class="asset-row">
                        <span class="asset-path" title={path}>{index + 1}. {path}</span>
                        <div class="asset-actions">
                            <button type="button" class="b3-button b3-button--outline" disabled={index === 0}
                                aria-label={widgetMessage("widget.media.moveImageUp", { value1: String(index + 1) })} onclick={() => moveImage(index, -1)}>{widgetMessage("settings.moveUp")}</button>
                            <button type="button" class="b3-button b3-button--outline" disabled={index === PicAssetPaths.length - 1}
                                aria-label={widgetMessage("widget.media.moveImageDown", { value1: String(index + 1) })} onclick={() => moveImage(index, 1)}>{widgetMessage("settings.moveDown")}</button>
                            <button type="button" class="b3-button b3-button--outline"
                                aria-label={widgetMessage("widget.media.removeImage", { value1: String(index + 1) })} onclick={() => removeImage(index)}>{widgetMessage("widget.media.remove")}</button>
                        </div>
                    </div>
                {:else}<p class="ft__secondary">{widgetMessage("widget.media.noImagesYetAddImagesFromThisWorkspace")}</p>{/each}
            </SettingSection>
        {/if}

        <SettingSection title={widgetMessage("widget.media.playbackSettings")}>
            <SettingRow title={widgetMessage("widget.media.autoplay")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicAutoPlay} />
            </SettingRow>
            {#if PicAutoPlay}
                <SettingRow title={widgetMessage("widget.media.slideInterval")}>
                    <input type="number" bind:value={PicInterval} class="control-sm" />
                    <span>{widgetMessage("widget.media.seconds")}</span>
                </SettingRow>
            {/if}
            <SettingRow title={widgetMessage("widget.media.showNavigationArrows")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicNavigation} />
            </SettingRow>
            <SettingRow title={widgetMessage("widget.media.shuffle")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicRandomSwitch} />
            </SettingRow>
        </SettingSection>

        <SettingSection title={widgetMessage("widget.media.pagination")}>
            <SettingRow title={widgetMessage("widget.media.showPagination")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicPagination} />
            </SettingRow>
            {#if PicPagination}
                <SettingRow title={widgetMessage("widget.media.paginationStyle")}>
                    <select bind:value={PicPaginationType} class="control-sm">
                        <option value="bullets">{widgetMessage("widget.media.dots")}</option>
                        <option value="fraction">{widgetMessage("widget.media.fraction")}</option>
                        <option value="progressbar">{widgetMessage("widget.media.progressBar")}</option>
                    </select>
                </SettingRow>
                {#if PicPaginationType === "bullets"}
                    <SettingRow title={widgetMessage("widget.media.dynamicDots")}>
                        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicPaginationDyBu} />
                    </SettingRow>
                {:else if PicPaginationType === "progressbar"}
                    <SettingRow title={widgetMessage("widget.media.reverseProgressBarDirection")}>
                        <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={PicPaginationPrOp} />
                    </SettingRow>
                {/if}
            {/if}
        </SettingSection>

        <SettingSection title={widgetMessage("widget.media.slideTransition")}>
            <SettingRow title={widgetMessage("widget.media.transitionType")}>
                <select bind:value={PicEffect} class="control-sm">
                    <option value="slide">{widgetMessage("widget.media.slide")}</option>
                    <option value="fade">{widgetMessage("widget.media.fade")}</option>
                    <option value="cube">{widgetMessage("widget.media.cube")}</option>
                    <option value="coverflow">{widgetMessage("widget.media.coverFlow")}</option>
                    <option value="flip">{widgetMessage("widget.media.flip")}</option>
                </select>
            </SettingRow>
            {#if PicEffect === "slide"}
                <SettingRow title={widgetMessage("widget.media.imagesPerPage")}>
                    <input type="number" bind:value={PicSlidesPerView} class="control-sm" />
                </SettingRow>
            {/if}
        </SettingSection>
    {:else}
        <AdvancedFeatureLock
            title={widgetMessage("widget.picCaro.title")}
            subtitle={widgetMessage("widget.media.rotateACollectionOfPictures")}
            icon="image"
            features={[
                widgetMessage("widget.media.rotateImagesAutomatically"),
                widgetMessage("widget.media.chooseASlideTransition"),
                widgetMessage("widget.media.showPhotosOrWallpapers")
            ]}
            highlights={[widgetMessage("widget.media.autoAdvance"), widgetMessage("widget.media.transitions"), widgetMessage("widget.media.imageDisplay")]}
        />
    {/if}
</div>

<style>
    .asset-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-block: 8px; }
    .asset-path { flex: 1 1 160px; min-width: 0; overflow-wrap: anywhere; color: var(--b3-theme-on-surface); }
    .asset-actions { display: flex; flex-wrap: wrap; gap: 4px; }
</style>
