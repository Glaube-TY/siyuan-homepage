<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import MusicPlayerIcon from "./MusicPlayerIcon.svelte";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";
    import { requestOpenMobileMusicPlayer } from "./musicMobilePlayerBridge";
    const { t: uiText } = useI18n();

    let advancedEnabled = $state(getHomepageEntitlementSnapshot().advanced);
    let opening = $state(false);
    let errorMessage = $state("");
    let openRequestVersion = 0;

    async function openPlayer(): Promise<void> {
        if (!advancedEnabled || opening) return;
        opening = true;
        errorMessage = "";
        const version = ++openRequestVersion;
        try {
            for (let attempt = 0; attempt < 48; attempt++) {
                const request = requestOpenMobileMusicPlayer();
                if (request.handled) {
                    errorMessage = request.unavailableReason || "";
                    return;
                }
                await new Promise<void>((resolve) => window.setTimeout(resolve, 125));
                if (version !== openRequestVersion) return;
            }
            errorMessage = uiText("mobile.music.nasPlayerIsStartingTryAgainShortly");
        } finally {
            if (version === openRequestVersion) opening = false;
        }
    }

    onMount(() => subscribeHomepageEntitlement((snapshot) => {
        advancedEnabled = snapshot.advanced;
        if (!snapshot.advanced) {
            openRequestVersion += 1;
            opening = false;
            errorMessage = "";
        }
    }));

    onDestroy(() => {
        openRequestVersion += 1;
    });
</script>

<div class="music-mobile-launcher" class:has-error={!!errorMessage}>
    {#if advancedEnabled}
        <button type="button" disabled={opening} onclick={() => void openPlayer()}>
            <span class="music-mobile-launcher__icon"><MusicPlayerIcon name="headphones" size={32} /></span>
            <span class="music-mobile-launcher__copy">
                <strong>{opening ? uiText("mobile.music.openingPlayer") : uiText("mobile.music.openNasPlayer")}</strong>
                <small>{uiText("mobile.music.playbackContinuesAfterYouCloseTheHomepage")}</small>
            </span>
        </button>
        {#if errorMessage}<p role="status">{errorMessage}</p>{/if}
    {:else}
        <AdvancedFeatureLock
            title={uiText("widget.musicPlayer.title")}
            subtitle={uiText("mobile.music.playNasMusicOnDesktopAndMobile")}
            icon="music"
            features={[uiText("mobile.music.switchesBetweenLocalAndRemoteNasAddresses"), uiText("mobile.music.artworkLyricsPlaylistsAndQueue")]}
            highlights={[uiText("mobile.music.nasMusic"), uiText("mobile.music.crossDeviceQueue")]}
            compact
        />
    {/if}
</div>

<style lang="scss">
    .music-mobile-launcher {
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 8px;
        box-sizing: border-box;
    }

    button {
        width: min(100%, 24rem);
        min-height: 5rem;
        display: flex;
        align-items: center;
        gap: 0.85rem;
        padding: 0.8rem 1rem;
        border: 1px solid color-mix(in srgb, var(--b3-theme-primary) 35%, var(--b3-border-color));
        border-radius: 1rem;
        background: color-mix(in srgb, var(--b3-theme-background) 88%, var(--b3-theme-primary) 12%);
        color: var(--b3-theme-on-background);
        text-align: left;

        &:disabled {
            opacity: 0.65;
        }
    }

    .music-mobile-launcher__icon {
        width: 3.1rem;
        height: 3.1rem;
        flex: none;
        display: grid;
        place-items: center;
        border-radius: 50%;
        background: var(--b3-theme-primary);
        color: var(--b3-theme-on-primary);
    }

    .music-mobile-launcher__copy {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;

        strong {
            font-size: 1rem;
        }

        small {
            color: color-mix(in srgb, var(--b3-theme-on-background) 76%, var(--b3-theme-background));
            line-height: 1.4;
        }
    }

    .has-error button {
        min-height: 48px;
        flex-shrink: 0;
        padding-block: 4px;
    }

    .has-error .music-mobile-launcher__icon {
        width: 40px;
        height: 40px;
    }

    .has-error small {
        display: none;
    }

    p {
        margin: 4px 0 0;
        color: color-mix(in srgb, var(--b3-theme-on-background) 67%, var(--b3-theme-error));
        overflow-wrap: anywhere;
        font-size: 0.8rem;
        line-height: 1.45;
        text-align: center;
    }
</style>
