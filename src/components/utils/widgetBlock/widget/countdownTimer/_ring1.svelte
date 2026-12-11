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

    const RING_RADIUS = 47;

    // 计算总秒数
    let totalSeconds = $derived(hours * 3600 + minutes * 60 + seconds);
    run(() => {
        timeRemaining = totalSeconds;
    });

    // 格式化显示时间
    let displayHours = $derived(Math.floor(timeRemaining / 3600));
    let displayMinutes = $derived(Math.floor((timeRemaining % 3600) / 60));
    let displaySeconds = $derived(timeRemaining % 60);

    // 环形进度计算 - 反向逻辑：从满到空
     // 与SVG中的半径保持一致
    let circumference = $derived(2 * Math.PI * RING_RADIUS);
    // 反向进度：从1(满)到0(空)，基于剩余时间比例
    let remainingProgress = $derived(totalSeconds > 0 ? timeRemaining / totalSeconds : 0);
    // 确保进度值在0-1之间
    let clampedProgress = $derived(Math.max(0, Math.min(1, remainingProgress)));
    let progressOffset = $derived(circumference * (1 - clampedProgress));

    // 格式化时间文本
    function formatTimeText(): string {
        const hours = displayHours;
        const minutes = displayMinutes;
        const seconds = displaySeconds;

        if (hours > 0) {
            return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
        } else {
            return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
        }
    }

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

<div class="content-display-ring1" class:mobile>
    {#if advancedEnabled}
        <svg class="progress-ring" viewBox="0 0 100 100">
            <!-- 背景圆环 -->
            <circle
                class="progress-ring-bg"
                cx="50"
                cy="50"
                r="47"
                stroke="var(--b3-border-color)"
                stroke-width="6"
                fill="none"
            />
            <!-- 进度圆环 -->
            <circle
                class="progress-ring-progress"
                cx="50"
                cy="50"
                r="47"
                stroke="var(--b3-theme-primary)"
                stroke-width="6"
                fill="none"
                stroke-dasharray={circumference}
                stroke-dashoffset={progressOffset}
                stroke-linecap="round"
                transform="rotate(-90 50 50)"
            />
            {#if mobile}
                <text class="mobile-time" x="50" y="50" text-anchor="middle" dominant-baseline="middle">
                    {formatTimeText()}
                </text>
            {:else}
            <!-- 时间显示 -->
            <g class="time-display">
                <text
                    x="50"
                    y="30"
                    font-size="12"
                    text-anchor="middle"
                    dominant-baseline="middle"
                    opacity="0.5"
                >
                    {formatTimeText()}
                </text>
                <text
                    x="50"
                    y="50"
                    font-size="20"
                    fill="var(--b3-theme-primary)"
                    text-anchor="middle"
                    dominant-baseline="middle"
                >
                    {#if displayHours > 0}
                        {displayHours
                            .toString()
                            .padStart(2, "0")}:{displayMinutes
                            .toString()
                            .padStart(2, "0")}:{displaySeconds
                            .toString()
                            .padStart(2, "0")}
                    {:else}
                        {displayMinutes
                            .toString()
                            .padStart(2, "0")}:{displaySeconds
                            .toString()
                            .padStart(2, "0")}
                    {/if}
                </text>
            </g>

            <!-- 倒计时控制 -->
            <!-- 暂停/继续按钮 -->
            <g
                class="control-button pause-button"
                onclick={togglePause}
                role="button"
                tabindex={isRunning ? 0 : -1}
                aria-disabled={!isRunning}
                aria-label={isPaused ? widgetMessage("widget.time.resumeTimer") : widgetMessage("widget.time.pauseTimer")}
                onkeydown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        togglePause();
                    }
                }}
            >
                <circle
                    cx="36"
                    cy="69"
                    r="8"
                    fill="var(--b3-theme-primary)"
                    class="button-bg"
                    style="opacity: {!isRunning ? 0.5 : 1}"
                />
                <g
                    class="button-icon"
                    style="pointer-events: none; opacity: {!isRunning
                        ? 0.5
                        : 1}"
                >
                    {#if isPaused}
                        <!-- 播放图标：三角形，稍微往右移一点 -->
                        <polygon points="34,66 34,72 40,69" fill="white" />
                    {:else}
                        <!-- 暂停图标：两竖线 -->
                        <rect
                            x="33.5"
                            y="65"
                            width="1.5"
                            height="8"
                            fill="white"
                        />
                        <rect
                            x="37"
                            y="65"
                            width="1.5"
                            height="8"
                            fill="white"
                        />
                    {/if}
                </g>
            </g>
            <!-- 停止按钮 -->
            <g
                class="control-button stop-button"
                onclick={stopCountdown}
                role="button"
                tabindex="0"
                aria-label={widgetMessage("widget.time.stopTimer")}
                onkeydown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        stopCountdown();
                    }
                }}
            >
                <rect
                    x="57"
                    y="61"
                    width="16"
                    height="16"
                    rx="4"
                    ry="4"
                    fill="var(--b3-theme-primary)"
                    class="button-bg"
                />
                <!-- 停止图标：X -->
                <rect
                    x="61"
                    y="65"
                    width="8"
                    height="8"
                    rx="2"
                    ry="2"
                    fill="var(--b3-theme-on-primary, HighlightText)"
                    class="button-icon"
                    style="pointer-events: none;"
                />
            </g>
            {/if}
        </svg>
        {#if mobile}
            <div class="mobile-controls">
                <button
                    type="button"
                    onclick={togglePause}
                    disabled={!isRunning}
                    aria-label={isPaused ? widgetMessage("widget.time.resumeTimer") : widgetMessage("widget.time.pauseTimer")}
                >
                    {#if isPaused}<Play size={18} />{:else}<Pause size={18} />{/if}
                </button>
                <button type="button" onclick={stopCountdown} aria-label={widgetMessage("widget.time.stopTimer")}>
                    <Square size={18} />
                </button>
            </div>
        {/if}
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
    .content-display-ring1 {
        width: 100%;
        height: 100%;
        display: flex;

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

        .progress-ring {
            width: 100%;
            height: 100%;

            .progress-ring-bg {
                transition: stroke 0.3s ease;
            }

            .progress-ring-progress {
                transition: stroke-dashoffset 0.5s ease;
                filter: drop-shadow(
                    0 0 4px color-mix(in srgb, var(--b3-theme-primary) 30%, transparent)
                );
            }
        }
    }
    .content-display-ring1.mobile {
        flex-direction: column;
        justify-content: center;
        align-items: center;
        gap: 4px;

        .progress-ring {
            width: auto;
            height: min(100px, calc(100% - 48px));
            min-height: 0;
            max-width: 100%;
        }

        .mobile-time {
            fill: var(--b3-theme-on-background, CanvasText);
            font-size: 19px;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
        }
    }

    .mobile-controls {
        display: flex;
        flex: 0 0 auto;
        gap: 8px;

        button {
            display: grid;
            width: 44px;
            height: 44px;
            place-items: center;
            border: 1px solid var(--b3-border-color, ButtonBorder);
            border-radius: 8px;
            background: var(--b3-theme-surface, ButtonFace);
            color: var(--b3-theme-on-background, CanvasText);
            touch-action: manipulation;
            cursor: pointer;
        }
    }
</style>
