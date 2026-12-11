<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { run } from 'svelte/legacy';

    import { onMount, onDestroy } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import Play from "@lucide/svelte/icons/play";
    import Pause from "@lucide/svelte/icons/pause";
    import Square from "@lucide/svelte/icons/square";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        hours?: number;
        minutes?: number;
        seconds?: number;
        beforeCountdown: boolean;
        mobile?: boolean;
    }

    let {
        plugin,
        hours = 0,
        minutes = 0,
        seconds = 0,
        mobile = false,
        beforeCountdown = $bindable()
    }: Props = $props();

    let advancedEnabled = $state(false);
    let timeRemaining: number = $state(); // 剩余时间（秒）
    let isRunning: boolean = $state(false);
    let isPaused: boolean = $state(false);
    let interval: number | null = null;

    // 计算总秒数
    let totalSeconds = $derived(hours * 3600 + minutes * 60 + seconds);
    run(() => {
        timeRemaining = totalSeconds;
    });

    // 格式化显示时间
    let displayHours = $derived(Math.floor(timeRemaining / 3600));
    let displayMinutes = $derived(Math.floor((timeRemaining % 3600) / 60));
    let displaySeconds = $derived(timeRemaining % 60);

    // 开始倒计时
    function startCountdown() {
        if (timeRemaining <= 0) return;

        isRunning = true;
        isPaused = false;

        interval = window.setInterval(() => {
            if (timeRemaining > 0 && !isPaused) {
                timeRemaining--;
            } else if (timeRemaining <= 0) {
                // 倒计时结束
                stopCountdown();
                // 可以添加提示音或其他结束提示
            }
        }, 1000);
    }

    // 暂停/继续
    function togglePause() {
        isPaused = !isPaused;
    }

    // 停止倒计时并返回起始页面
    function stopCountdown() {
        isRunning = false;
        isPaused = false;
        beforeCountdown = false;
        timeRemaining = totalSeconds;

        if (interval) {
            clearInterval(interval);
            interval = null;
        }
    }

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
        startCountdown(); // 组件挂载时自动开始倒计时
    });

    onDestroy(() => {
        if (interval) {
            clearInterval(interval);
        }
    });
</script>

<div class="content-display-default" class:mobile>
    {#if advancedEnabled}
        <div class="countdown-header">
            <div class="countdown-item">
                <span class="time-number"
                    >{displayHours.toString().padStart(2, "0")}</span
                >
                <span class="time-label">{widgetMessage("widget.time.h")}</span>
            </div>
            <div class="countdown-separator">:</div>
            <div class="countdown-item">
                <span class="time-number"
                    >{displayMinutes.toString().padStart(2, "0")}</span
                >
                <span class="time-label">{widgetMessage("widget.time.min")}</span>
            </div>
            <div class="countdown-separator">:</div>
            <div class="countdown-item">
                <span class="time-number"
                    >{displaySeconds.toString().padStart(2, "0")}</span
                >
                <span class="time-label">{widgetMessage("widget.time.s")}</span>
            </div>
        </div>

        <div class="countdown-controls">
            <button
                class="control-button pause-button"
                onclick={togglePause}
                disabled={!isRunning}
                aria-label={isPaused ? widgetMessage("widget.time.resumeTimer") : widgetMessage("widget.time.pauseTimer")}
                title={isPaused ? widgetMessage("widget.time.resumeTimer") : widgetMessage("widget.time.pauseTimer")}
            >
                {#if isPaused}
                    <Play size={18} />
                {:else}
                    <Pause size={18} />
                {/if}
            </button>
            <button
                class="control-button stop-button"
                onclick={stopCountdown}
                aria-label={widgetMessage("widget.time.stopTimer")}
                title={widgetMessage("widget.time.stopTimer")}
            >
                <Square size={18} />
            </button>
        </div>
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.countdownTimer.title")}
                subtitle={widgetMessage("widget.time.countDownToAnImportantTimeInOne")}
                icon="time"
                features={[
                    widgetMessage("widget.time.countdownToASetTime"),
                    widgetMessage("widget.time.chooseADisplayStyle"),
                    widgetMessage("widget.time.trackExamsDeadlinesAndAnniversaries")
                ]}
                highlights={[widgetMessage("widget.countdownTimer.title"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.countdown.title")]}
                compact
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .content-display-default {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;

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

        .countdown-header {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            font-family: "Courier New", monospace;

            .countdown-item {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 0.25rem;

                .time-number {
                    font-size: 2.5rem;
                    font-weight: 700;
                    color: var(--b3-theme-primary);
                    line-height: 1;
                }

                .time-label {
                    font-size: 0.75rem;
                    color: var(--b3-theme-on-surface-light);
                    font-weight: 500;
                }
            }

            .countdown-separator {
                font-size: 2rem;
                font-weight: 600;
                color: var(--b3-theme-primary);
                margin: 0 0.25rem;
                align-self: flex-start;
                padding-top: 0.5rem;
            }
        }

        .countdown-controls {
            display: flex;
            gap: 1rem;

            .control-button {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                min-height: 34px;
                padding: 6px 12px;
                border: 1px solid var(--b3-border-color, ButtonBorder);
                border-radius: 8px;
                background: var(--b3-theme-surface, ButtonFace);
                font-size: 0.875rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s ease;

                :global(svg) {
                    font-size: 0.75rem;
                }

                &.pause-button {
                    --shp-countdown-action: var(--b3-theme-primary, LinkText);
                }

                &.stop-button {
                    --shp-countdown-action: var(--b3-theme-error, var(--b3-theme-on-background, CanvasText));
                }

                &:enabled {
                    color: var(--shp-countdown-action);
                    border-color: color-mix(in srgb, var(--shp-countdown-action) 28%, var(--b3-border-color, ButtonBorder));
                }

                &:hover:enabled {
                    background: color-mix(in srgb, var(--shp-countdown-action) 9%, var(--b3-theme-surface, ButtonFace));
                }

                &:focus-visible {
                    outline: 2px solid var(--shp-countdown-action);
                    outline-offset: 2px;
                }

                &:disabled {
                    color: var(--b3-theme-on-surface-light, GrayText);
                    cursor: not-allowed;
                }
            }
        }
    }
    .content-display-default.mobile {
        gap: 4px;

        .countdown-header {
            gap: 4px;

            .countdown-item {
                gap: 2px;

                .time-number {
                    color: var(--b3-theme-on-background, CanvasText);
                    font-size: 22px;
                }

                .time-label {
                    color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background, CanvasText));
                }
            }

            .countdown-separator {
                padding: 0;
                margin: 0;
                font-size: 22px;
                line-height: 1;
            }
        }

        .countdown-controls {
            gap: 8px;

            .control-button {
                justify-content: center;
                width: 44px;
                height: 44px;
                padding: 0;
                touch-action: manipulation;
            }
        }
    }
</style>
