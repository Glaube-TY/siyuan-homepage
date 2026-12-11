<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount, onDestroy } from "svelte";
    import { showMessage } from "siyuan";
    import { acquireCYBMOKDataRuntime, flushPendingCYBMOKKnocks, getCYBMOKStoreStatus, recordCYBMOKKnock } from "./cybmokData";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import Volume2 from "@lucide/svelte/icons/volume-2";
    import VolumeX from "@lucide/svelte/icons/volume-x";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";
    const { t: widgetMessage } = useI18n();

    interface Props {
        contentTypeJson?: string;
        placement?: string;
        plugin: any;
    }

    let { contentTypeJson = "{}", plugin, placement }: Props = $props();
    const mobile = $derived(placement === "mobile");

    let parsedContent = $derived(JSON.parse(contentTypeJson));
    let CMKnockSound = $derived(parsedContent.data?.CMKnockSound || "普通");

    let advancedEnabled: boolean = $state(false);
    let MOKImgPath: string = $state("");
    let isKnocking: boolean = $state(false);
    let knockSoundPath: string = "";
    let showMeritText: boolean = $state(false);
    let meritTextY: number = $state(25);
    let classicDesktop = $state(false);
    let sessionKnocks = $state(0);
    let muted = $state(false);

    let floatAnimationInterval: ReturnType<typeof setInterval> | null = null;
    let knockResetTimeout: ReturnType<typeof setTimeout> | null = null;
    let releaseCYBMOKDataRuntime: (() => void) | null = null;

    onMount(async () => {
        releaseCYBMOKDataRuntime = acquireCYBMOKDataRuntime();
        advancedEnabled = plugin.ADVANCED;

        MOKImgPath = `/plugins/siyuan-homepage/asset/Icon/木鱼.svg`;

        knockSoundPath = `/plugins/siyuan-homepage/asset/music/CYBMOK/${CMKnockSound}.mp3`;

        const status = await getCYBMOKStoreStatus();
        if (!status.ok) {
            showMessage(status.message, 4000);
        }
    });

    onDestroy(() => {
        void flushPendingCYBMOKKnocks().catch((error) => {
            console.warn("[CYBMOK] 组件销毁前写入失败，已保留待写计数", error);
        });
        releaseCYBMOKDataRuntime?.();
        releaseCYBMOKDataRuntime = null;
        // 清理漂浮动画 interval
        if (floatAnimationInterval) {
            clearInterval(floatAnimationInterval);
            floatAnimationInterval = null;
        }
        // 清理敲击复位 timeout
        if (knockResetTimeout) {
            clearTimeout(knockResetTimeout);
            knockResetTimeout = null;
        }
    });

    async function handleKnock() {
        if (classicDesktop) {
            if (!muted) playKnockSound();
            sessionKnocks += 1;
            recordKnock();
            markKnock();
            return;
        }
        // 播放音效
        playKnockSound();

        // 显示功德文字
        showMeritText = true;
        meritTextY = 25;

        // 清理上一次的漂浮动画
        if (floatAnimationInterval) {
            clearInterval(floatAnimationInterval);
        }

        // 文字漂浮动画
        floatAnimationInterval = setInterval(() => {
            meritTextY -= 1;
            if (meritTextY <= 10) {
                clearInterval(floatAnimationInterval);
                floatAnimationInterval = null;
                showMeritText = false;
            }
        }, 50);

        // 记录敲击次数 - 立即执行，不等待
        recordKnock();
        markKnock();
    }

    function markKnock(): void {
        // 清理上一次的敲击复位 timeout
        if (knockResetTimeout) {
            clearTimeout(knockResetTimeout);
        }

        // 敲击动画
        isKnocking = true;
        knockResetTimeout = setTimeout(() => {
            isKnocking = false;
            knockResetTimeout = null;
        }, 200);
    }

    function playKnockSound() {
        try {
            // 创建音频对象
            const audio = new Audio(knockSoundPath);
            audio.volume = 0.7; // 设置音量
            audio.play().catch((error) => {
                console.log("音效播放失败:", error);
            });
        } catch (error) {
            console.log("音效创建失败:", error);
        }
    }

    function recordKnock() {
        recordCYBMOKKnock();
    }
</script>

{#snippet woodVisual()}
    <svg viewBox="0 0 100 100" aria-hidden={mobile || undefined}>
        <!-- 背景渐变定义 -->
        <defs>
            <linearGradient id="topGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#4A4A4A" />
                <stop offset="100%" stop-color="#535353" />
            </linearGradient>
            <linearGradient
                id="bottomGradient"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
            >
                <stop offset="0%" stop-color="#2A2A2A" />
                <stop offset="100%" stop-color="#1A1A1A" />
            </linearGradient>
        </defs>

        <!-- 渐变背景 -->
        <rect width="100" height="50" fill="url(#topGradient)" />
        <rect
            x="0"
            y="50"
            width="100"
            height="50"
            fill="url(#bottomGradient)"
        />

        <!-- 渐变定义 -->
        <defs>
            <radialGradient id="haloGradient" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#FFD700" stop-opacity="0.8" />
                <stop offset="50%" stop-color="#FFA500" stop-opacity="0.4" />
                <stop offset="100%" stop-color="#FF8C00" stop-opacity="0" />
            </radialGradient>
        </defs>

        <!-- 渐变半圆环背景 -->
        <path
            d="M 25 50 A 25 25 0 0 1 75 50"
            fill="none"
            stroke="url(#haloGradient)"
            stroke-width="8"
            opacity={isKnocking ? "1" : "0.6"}
            style="transition: opacity 0.2s ease-in-out;"
        />

        <!-- 木鱼 -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <image
            href={MOKImgPath}
            x={isKnocking ? "25" : "20"}
            y={isKnocking ? "27.5" : "25"}
            width={isKnocking ? "45" : "50"}
            height={isKnocking ? "45" : "50"}
            onclick={mobile ? undefined : handleKnock}
            style="cursor: pointer; transition: all 0.2s ease-in-out;"
        />

        <!-- 功德+1漂浮文字 -->
        {#if showMeritText}
            <text
                x="50"
                y={meritTextY}
                text-anchor="middle"
                font-size="8"
                font-family="Courier New, monospace"
                fill="#e6e6e6"
                font-weight="bold"
                opacity={meritTextY > 15 ? "1" : "0"}
                style="transition: opacity 0.1s ease-in-out;"
            >
                {widgetMessage("widget.media.merit1")}
            </text>
        {/if}

        <!-- 功德数 -->
        <text
            x="50"
            y="85"
            text-anchor="middle"
            font-size="12"
            font-family="Courier New, monospace"
            fill="#e6e6e6"
            font-weight="bold"
        >
            {widgetMessage("widget.media.boundlessMerit")}
        </text>

        <!-- 木鱼棒 -->
        <g transform="translate(75, 35)">
            <rect
                x="-2"
                y="-15"
                width="4"
                height="30"
                fill="#e6e6e6"
                rx="2"
                transform={isKnocking ? "rotate(-70)" : "rotate(5)"}
                style="transition: transform 0.2s ease-in-out;"
            />
            <circle
                cx="0"
                cy="-15"
                r="3"
                fill="#e6e6e6"
                transform={isKnocking ? "rotate(-70)" : "rotate(5)"}
                style="transition: transform 0.2s ease-in-out;"
            />
        </g>
    </svg>
{/snippet}

<div style:display="contents" use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
{#if advancedEnabled}
    {#if classicDesktop}
        <section class="classic-wood" aria-label={widgetMessage("widget.cybMok.title")}>
            <header><h3>{widgetMessage("widget.cybMok.title")}</h3><button type="button" class="wood-sound" aria-label={widgetMessage("widget.media.mute")} aria-pressed={muted} title={muted ? widgetMessage("widget.media.turnSoundOn") : widgetMessage("widget.media.turnSoundOff")} onclick={() => { muted = !muted; }}>
                {#if muted}<VolumeX size={16} />{:else}<Volume2 size={16} />{/if}
            </button></header>
            <button type="button" class="wood-knock" class:knocking={isKnocking} aria-label={widgetMessage("widget.media.tapWoodenFish")} onclick={handleKnock}>
                <span class="wood-shape" aria-hidden="true" style:--hp-wood-image={`url("${MOKImgPath}")`}></span>
            </button>
            <div class="wood-count"><output aria-label={widgetMessage("widget.media.meritThisSession")}>{sessionKnocks}</output><span>{widgetMessage("widget.media.meritThisSession")}</span></div>
        </section>
    {:else if mobile}
        <button type="button" class="mobile-knock" aria-label={widgetMessage("widget.media.tapWoodenFish")} onclick={handleKnock}>
            {@render woodVisual()}
        </button>
    {:else}
        {@render woodVisual()}
    {/if}
{:else}
    <div class="content-not-advanced">
        <AdvancedFeatureLock
            title={widgetMessage("widget.cybMok.title")}
            subtitle={widgetMessage("widget.media.tapTheWoodenFishToRelax")}
            icon="check"
            features={[
                widgetMessage("widget.media.tapToEarnMerit"),
                widgetMessage("widget.media.takeAMomentForYourself")
            ]}
            highlights={[widgetMessage("widget.media.woodenFish"), widgetMessage("widget.media.tap")]}
            compact
        />
    </div>
{/if}
</div>

<style lang="scss">
    .mobile-knock {
        width: 100%;
        height: 100%;
        min-width: 44px;
        min-height: 44px;
        display: grid;
        place-items: center;
        padding: 0;
        border: 0;
        border-radius: inherit;
        background: linear-gradient(#4a4a4a, #535353 50%, #2a2a2a 50%, #1a1a1a);
        touch-action: manipulation;
        cursor: pointer;
    }

    .mobile-knock svg {
        display: block;
        width: 100%;
        height: 100%;
    }

    .mobile-knock:focus-visible {
        outline: 2px solid #fff;
        outline-offset: -4px;
    }

    .content-not-advanced {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        text-align: center;
        color: #666;
    }
</style>
