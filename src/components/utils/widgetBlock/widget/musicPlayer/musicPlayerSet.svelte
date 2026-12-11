<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { showMessage } from "siyuan";
    import { mount, onDestroy, onMount } from "svelte";
    import { svelteDialog } from "@/libs/dialog";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { canUseElectronLocalFileSystem } from "@/components/tools/runtimeEnv";
    import {
        buildMusicPlayerIndex,
        rebuildMusicPlayerIndex,
        getMusicPlayerIndexProgress,
    } from "./musicPlayerIndexController";
    import type { MusicPlayerIndexActionResult } from "./musicPlayerIndexController";
    import type { MusicMetadataIndexProgress } from "./musicPlayerTypes";
    import { DEFAULT_MUSIC_METADATA_INDEX_PROGRESS } from "./musicPlayerTypes";
    import { MusicMetadataIndexStore } from "./musicMetadataIndexStore";
    import MusicCloudConnectionDialog from "./MusicCloudConnectionDialog.svelte";
    import { MusicCloudSettingsStore } from "./musicCloudSettingsStore";
    import { subscribeMusicCloudConnectionStatus } from "./musicCloudConnectionStatus";
    import type { MusicCloudConnectionStatus } from "./musicCloudConnectionStatus";
    import type { MusicCloudStreamQuality, MusicSourceKind } from "./musicPlayerTypes";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled: boolean;
        plugin?: any;
        blockId?: string;
        musicFolderPath?: string;
        autoPlay?: boolean;
        showLyrics?: boolean;
        showCover?: boolean;
        scanSubfolders?: boolean;
        parseMetadata?: boolean;
        showFloatingMini?: boolean;
        sourceMode?: MusicSourceKind;
        cloudStreamQuality?: MusicCloudStreamQuality;
        cloudTranscodeFormat?: "auto" | "mp3";
    }

    let {
        advancedEnabled,
        plugin = undefined,
        blockId = "",
        musicFolderPath = $bindable(""),
        autoPlay = $bindable(false),
        showLyrics = $bindable(true),
        showCover = $bindable(true),
        scanSubfolders = $bindable(false),
        parseMetadata = $bindable(true),
        showFloatingMini = $bindable(false),
        sourceMode = $bindable<MusicSourceKind>("local"),
        cloudStreamQuality = $bindable<MusicCloudStreamQuality>("original"),
        cloudTranscodeFormat = $bindable<"auto" | "mp3">("auto"),
    }: Props = $props();

    let indexing = $state(false);
    let progress = $state<MusicMetadataIndexProgress>(DEFAULT_MUSIC_METADATA_INDEX_PROGRESS);
    let progressTimer: ReturnType<typeof setInterval> | null = null;
    let store: MusicMetadataIndexStore | null = null;
    let destroyed = false;
    let cloudConfigured = $state(false);
    let cloudLocalUrl = $state("");
    let cloudRemoteUrl = $state("");
    let cloudConnectionStatus = $state<MusicCloudConnectionStatus | null>(null);
    let unsubscribeCloudConnectionStatus: (() => void) | null = null;

    async function refreshCloudStatus() {
        if (!plugin) return;
        const profile = (await new MusicCloudSettingsStore(plugin).load()).profile;
        if (destroyed) return;
        cloudConfigured = !!profile;
        cloudLocalUrl = profile?.localBaseUrl || "";
        cloudRemoteUrl = profile?.remoteBaseUrl || "";
    }

    onMount(() => {
        unsubscribeCloudConnectionStatus = subscribeMusicCloudConnectionStatus((status) => { cloudConnectionStatus = status; });
        void refreshCloudStatus();
    });

    function openCloudSettings() {
        if (!plugin) return;
        const dialog = svelteDialog({
            title: widgetMessage("widget.media.configureNasMusic"),
            width: "min(680px, calc(100vw - 32px))",
            height: "min(620px, calc(100vh - 48px))",
            constructor: (containerEl: HTMLElement) => mount(MusicCloudConnectionDialog, {
                target: containerEl,
                props: { plugin, onClose: () => dialog.close(), onSaved: () => void refreshCloudStatus() },
            }),
        });
    }

    function ensureStore(): MusicMetadataIndexStore | null {
        if (!plugin) return null;
        if (!store) store = new MusicMetadataIndexStore(plugin);
        return store;
    }

    async function refreshProgress() {
        const live = getMusicPlayerIndexProgress(blockId);
        if (live && (live.running || live.completedAt || live.total > 0)) {
            if (!destroyed) progress = live;
            return;
        }

        const s = ensureStore();
        if (s && musicFolderPath) {
            const stored = await s.getStoredLibraryProgress(musicFolderPath, scanSubfolders);
            if (!destroyed && stored) {
                progress = stored;
                return;
            }
        }

        if (!destroyed) {
            progress = DEFAULT_MUSIC_METADATA_INDEX_PROGRESS;
        }
    }

    function startProgressTimer() {
        if (progressTimer) return;
        progressTimer = setInterval(() => {
            refreshProgress();
        }, 1000);
    }

    function stopProgressTimer() {
        if (progressTimer) {
            clearInterval(progressTimer);
            progressTimer = null;
        }
    }

    $effect(() => {
        if (progress.running) {
            startProgressTimer();
        } else {
            stopProgressTimer();
        }
    });

    onDestroy(() => {
        destroyed = true;
        unsubscribeCloudConnectionStatus?.();
        stopProgressTimer();
    });

    function buildIndexMessage(result: MusicPlayerIndexActionResult, action: "build" | "rebuild"): string {
        if (result.ok === false) {
            switch (result.reason) {
                case "metadata_disabled":
                    return widgetMessage("widget.media.enableReadFileMetadataBeforeChangingTheIndex");
                case "no_controller":
                    return widgetMessage("widget.media.openThisPlayerBeforeBuildingItsIndex");
                case "no_music":
                    return widgetMessage("widget.media.noTracksToIndex");
                case "no_store":
                    return widgetMessage("widget.media.theIndexStoreIsUnavailableTryAgain");
            }
        }
        if (result.status === "running") {
            return widgetMessage("widget.media.musicIndexingIsRunningInTheBackground");
        }
        if (result.status === "up_to_date") {
            return widgetMessage("widget.media.theMusicIndexIsCurrent");
        }
        return action === "build"
            ? widgetMessage("widget.media.musicIndexingHasStartedInTheBackground")
            : widgetMessage("widget.media.rebuildingTheIndexForTheSelectedFolder");
    }

    function formatIndexTime(ts?: number): string {
        if (!ts) return "--";
        const d = new Date(ts);
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    async function handleBuildIndex() {
        if (indexing) return;
        if (!blockId) {
            showMessage(widgetMessage("widget.media.addAndSaveAMusicPlayerBeforeBuilding"));
            return;
        }
        indexing = true;
        try {
            const result = await buildMusicPlayerIndex(blockId);
            refreshProgress();
            showMessage(buildIndexMessage(result, "build"));
        } catch {
            showMessage(widgetMessage("widget.media.couldNotBuildTheIndexTryAgain"));
        } finally {
            indexing = false;
            refreshProgress();
        }
    }

    async function handleRebuildIndex() {
        if (indexing) return;
        if (!blockId) {
            showMessage(widgetMessage("widget.media.addAndSaveAMusicPlayerBeforeRebuilding"));
            return;
        }
        indexing = true;
        try {
            const result = await rebuildMusicPlayerIndex(blockId);
            refreshProgress();
            showMessage(buildIndexMessage(result, "rebuild"));
        } catch {
            showMessage(widgetMessage("widget.media.couldNotRebuildTheIndexTryAgain"));
        } finally {
            indexing = false;
            refreshProgress();
        }
    }

    $effect(() => {
        void blockId;
        void musicFolderPath;
        void scanSubfolders;
        refreshProgress();
    });

    async function selectMusicDirectory() {
        try {
            if (!canUseElectronLocalFileSystem()) {
                return showMessage(widgetMessage("widget.media.availableOnDesktopOnly2"));
            }
            const { filePaths } = await window
                .require("@electron/remote")
                .dialog.showOpenDialog({
                    properties: ["openDirectory", "createDirectory"],
                });
            if (filePaths && filePaths.length > 0) {
                musicFolderPath = filePaths[0];
            }
        } catch {
            // 静默处理
        }
    }
</script>

<div class="music-player-settings">
    {#if advancedEnabled}
        <SettingSection title={widgetMessage("widget.media.musicSource")}>
            <SettingRow title={widgetMessage("widget.media.source")}>
                <select class="b3-select" bind:value={sourceMode}>
                    <option value="local">{widgetMessage("widget.media.localMusic")}</option>
                    <option value="subsonic">{widgetMessage("widget.media.nasMusicSubsonicOpensubsonic")}</option>
                </select>
            </SettingRow>
            <p class="index-hint">{widgetMessage("widget.media.compatibleWithNavidromeAndOtherSubsonicOrOpensubsonic")}</p>
        </SettingSection>
        {#if sourceMode === "local"}
        <SettingSection title={widgetMessage("widget.media.musicLibrarySettings")}>
            <SettingRow title={widgetMessage("widget.media.musicFolder")}>
                <div class="file-path-group">
                    <input type="text" bind:value={musicFolderPath} placeholder={widgetMessage("widget.media.chooseAMusicFolder")} class="control-full" readonly />
                    <button title={widgetMessage("widget.media.chooseMusicFolder")} onclick={selectMusicDirectory} class="file-action-btn">
                        <SiyuanIcon name="folder" size={14} />
                    </button>
                </div>
            </SettingRow>
            <SettingRow title={widgetMessage("widget.media.scanSubfolders")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={scanSubfolders} />
            </SettingRow>
            <div class="index-actions">
                <p class="index-hint">{widgetMessage("widget.media.indexesTrackTitleArtistAlbumAndDurationCover")}</p>
                <div class="index-buttons">
                    <button class="b3-button" disabled={indexing || progress.running} onclick={handleBuildIndex}>{widgetMessage("widget.media.buildIndex")}</button>
                    <button class="b3-button b3-button--outline" disabled={indexing || progress.running} onclick={handleRebuildIndex}>{widgetMessage("widget.media.rebuildIndex")}</button>
                </div>
                {#if progress.running}
                    <p class="index-status">{widgetMessage("widget.media.buildingIndexProcessed")} {progress.processed}/{progress.total}{widgetMessage("widget.media.withTags")} {progress.indexed}{widgetMessage("widget.media.withBasicMetadata")} {progress.basic}{widgetMessage("widget.media.withIncompleteMetadata")} {progress.noTag}{widgetMessage("widget.media.failed")} {progress.failed}</p>
                {:else if progress.completedAt}
                    <p class="index-status">{widgetMessage("widget.media.indexCompleteWithTags")} {progress.indexed}{widgetMessage("widget.media.withBasicMetadata")} {progress.basic}{widgetMessage("widget.media.withIncompleteMetadata")} {progress.noTag}{widgetMessage("widget.media.failed")} {progress.failed}{widgetMessage("widget.media.updated")} {formatIndexTime(progress.completedAt)}</p>
                {:else if progress.lastMessage}
                    <p class="index-status">{progress.lastMessage}</p>
                {:else if blockId}
                    <p class="index-status-placeholder">{widgetMessage("widget.media.noIndexYetOpenThePlayerOrBuild")}</p>
                {/if}
            </div>
        </SettingSection>
        {:else}
        <SettingSection title={widgetMessage("mobile.catalog.musicService")}>
            <div class="cloud-summary">
                <strong>{cloudConfigured ? widgetMessage("widget.media.configured") : widgetMessage("widget.media.notConfigured")}</strong>
                {#if cloudLocalUrl}<span>{widgetMessage("widget.media.local2")}{cloudLocalUrl}</span>{/if}
                {#if cloudRemoteUrl}<span>{widgetMessage("widget.media.remote2")}{cloudRemoteUrl}</span>{/if}
                {#if cloudConnectionStatus}
                    <span>{widgetMessage("widget.media.lastStatus")}{cloudConnectionStatus.activeLabel}{widgetMessage("widget.media.local3")} {cloudConnectionStatus.localStatus}{widgetMessage("widget.media.remote3")} {cloudConnectionStatus.remoteStatus}</span>
                    {#if cloudConnectionStatus.serverSummary}<span>{widgetMessage("widget.media.server")}{cloudConnectionStatus.serverSummary}</span>{/if}
                    <span>{widgetMessage("widget.media.lastChecked")}{new Date(cloudConnectionStatus.checkedAt).toLocaleString()}</span>
                {/if}
            </div>
            <button class="b3-button" onclick={openCloudSettings}>{cloudConfigured ? widgetMessage("widget.media.editNasMusicSettings") : widgetMessage("widget.media.configureNasMusic")}</button>
            <SettingRow title={widgetMessage("widget.media.desktopStreamingQuality")}>
                <select class="b3-select" bind:value={cloudStreamQuality} onchange={() => { cloudTranscodeFormat = cloudStreamQuality === "original" ? "auto" : "mp3"; }}>
                    <option value="original">{widgetMessage("widget.media.originalQuality")}</option><option value="320">320 kbps</option><option value="192">192 kbps</option><option value="128">128 kbps</option>
                </select>
            </SettingRow>
        </SettingSection>
        {/if}

        <SettingSection title={widgetMessage("widget.media.playbackSettings")}>
            <SettingRow title={widgetMessage("widget.media.autoplay")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={autoPlay} />
            </SettingRow>
        </SettingSection>

        <SettingSection title={widgetMessage("widget.media.displaySettings")}>
            <SettingRow title={widgetMessage("widget.media.showLyrics")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showLyrics} />
            </SettingRow>
            <SettingRow title={widgetMessage("widget.media.showCover")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showCover} />
            </SettingRow>
            <SettingRow title={widgetMessage("widget.media.showMiniPlayerInTheBottomCorner")}>
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={showFloatingMini} />
            </SettingRow>
            {#if sourceMode === "local"}
                <SettingRow title={widgetMessage("widget.media.readFileMetadata")}>
                    <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={parseMetadata} />
                </SettingRow>
            {/if}
        </SettingSection>

    {:else}
        <AdvancedFeatureLock
            title={widgetMessage("widget.musicPlayer.title")}
            subtitle={widgetMessage("widget.media.playLocalAudioInMultipleFormatsAndPlayback")}
            icon="music"
            features={[
                widgetMessage("widget.media.readALocalMusicFolder"),
                widgetMessage("widget.media.playMp3WavAndFlacFiles"),
                widgetMessage("widget.media.playInOrderRepeatOrShuffle")
            ]}
            highlights={[widgetMessage("widget.media.localMusic"), widgetMessage("widget.media.multipleFormats"), widgetMessage("widget.media.playbackModes")]}
        />
    {/if}
</div>

<style lang="scss">
    .music-player-settings {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .index-actions {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .cloud-summary{display:flex;flex-direction:column;gap:.25rem;font-size:.8rem;color:var(--b3-theme-on-surface-light);word-break:break-all}.cloud-summary strong{color:var(--b3-theme-on-surface)}
    .index-hint {
        margin: 0;
        font-size: 0.8rem;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.4;
    }
    .index-buttons {
        display: flex;
        gap: 0.5rem;
    }
    .index-status {
        margin: 0;
        font-size: 0.8rem;
        color: var(--mp-detail-text, var(--b3-theme-on-surface));
        line-height: 1.4;
    }
    .index-status-placeholder {
        margin: 0;
        font-size: 0.8rem;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.4;
    }
</style>
