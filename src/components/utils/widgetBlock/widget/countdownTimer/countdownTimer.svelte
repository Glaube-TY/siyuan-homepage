<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";

    import Default from "./_default.svelte";
    import Ring1 from "./_ring1.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import Clock from "@lucide/svelte/icons/clock";
    import Play from "@lucide/svelte/icons/play";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement }: Props = $props();
    const mobile = $derived(placement === "mobile");
    const fieldId = $props.id();
    const hoursId = $derived(mobile ? `${fieldId}-hours` : "hours");
    const minutesId = $derived(mobile ? `${fieldId}-minutes` : "minutes");
    const secondsId = $derived(mobile ? `${fieldId}-seconds` : "seconds");

    let parsedContent = $derived(JSON.parse(contentTypeJson));
    let countdownTimerStyle = $derived(
        parsedContent?.data?.countdownTimerStyle || "default"
    );

    let advancedEnabled = $state(false);
    let beforeCountdown = $state(false);
    let hours = $state(0);
    let minutes = $state(0);
    let seconds = $state(0);
    const canStart = $derived((hours ?? 0) + (minutes ?? 0) + (seconds ?? 0) > 0);

    // 模拟加载文档数据
    onMount(async () => {
        advancedEnabled = plugin.ADVANCED;
    });
</script>

<div class="content-display" class:mobile>
    {#if advancedEnabled}
        {#if beforeCountdown}
            {#if countdownTimerStyle === "default"}
                <Default
                    {plugin}
                    {mobile}
                    hours={hours ?? 0}
                    minutes={minutes ?? 0}
                    seconds={seconds ?? 0}
                    bind:beforeCountdown
                ></Default>
            {:else if countdownTimerStyle === "ring1"}
                <Ring1
                    {plugin}
                    {mobile}
                    hours={hours ?? 0}
                    minutes={minutes ?? 0}
                    seconds={seconds ?? 0}
                    bind:beforeCountdown
                ></Ring1>
            {/if}
        {:else}
            <div class="content-not-started">
                <div class="countdown-header">
                    <Clock size={20} />
                    <h3>{widgetMessage("widget.time.setTimer")}</h3>
                </div>
                <div class="countdown-input-container">
                    <div class="time-input-group">
                        <label for={hoursId}>{mobile ? widgetMessage("widget.time.h") : widgetMessage("widget.time.hours")}</label>
                        <input
                            type="number"
                            name="hours"
                            id={hoursId}
                            bind:value={hours}
                            min="0"
                            max="99"
                            placeholder="0"
                        />
                        <span class="time-unit">{widgetMessage("widget.time.h")}</span>
                    </div>
                    <div class="time-separator">:</div>
                    <div class="time-input-group">
                        <label for={minutesId}>{mobile ? widgetMessage("widget.time.min") : widgetMessage("widget.time.minutes")}</label>
                        <input
                            type="number"
                            name="minutes"
                            id={minutesId}
                            bind:value={minutes}
                            min="0"
                            max="59"
                            placeholder="0"
                        />
                        <span class="time-unit">{widgetMessage("widget.time.min")}</span>
                    </div>
                    <div class="time-separator">:</div>
                    <div class="time-input-group">
                        <label for={secondsId}>{mobile ? widgetMessage("widget.time.s") : widgetMessage("widget.time.seconds")}</label>
                        <input
                            type="number"
                            name="seconds"
                            id={secondsId}
                            bind:value={seconds}
                            min="0"
                            max="59"
                            placeholder="0"
                        />
                        <span class="time-unit">{widgetMessage("widget.time.s")}</span>
                    </div>
                </div>
                <button
                    type="button"
                    class="start-button"
                    onclick={() => (beforeCountdown = true)}
                    disabled={!canStart}
                >
                    <Play size={18} />
                    {widgetMessage("widget.time.startTimer")}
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
    .content-display {
        width: 100%;
        height: calc(100%);
        display: flex;
        flex-direction: column;

        .content-not-advanced {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;
        }

        .content-not-started {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;

            .countdown-header {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                color: var(--b3-theme-primary);
                margin-bottom: 0.5rem;

                :global(svg) {
                    font-size: 1.5rem;
                }

                h3 {
                    margin: 0;
                    font-size: 1.2rem;
                    font-weight: 600;
                }
            }

            .countdown-input-container {
                display: flex;
                align-items: center;
                gap: 0.25rem;
                max-width: 100%;
                padding: 0 6px;
                box-sizing: border-box;

                .time-input-group {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    min-width: 0;
                    gap: 0.25rem;

                    label {
                        font-size: 0.7rem;
                        color: var(--b3-theme-on-surface-light);
                        font-weight: 500;
                    }

                    input {
                        width: min(45px, 100%);
                        height: 35px;
                        box-sizing: border-box;
                        text-align: center;
                        font-size: 1.1rem;
                        font-weight: 600;
                        border: 1px solid var(--b3-border-color);
                        border-radius: 6px;
                        background: var(--b3-theme-background);
                        color: var(--b3-theme-on-surface);
                        transition: all 0.2s ease;

                        &:focus {
                            outline: none;
                            border-color: var(--b3-theme-primary);
                            box-shadow: 0 0 0 2px
                                color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
                        }

                        &::-webkit-inner-spin-button,
                        &::-webkit-outer-spin-button {
                            -webkit-appearance: none;
                            margin: 0;
                        }
                    }

                    .time-unit {
                        font-size: 0.75rem;
                        color: var(--b3-theme-on-surface-light);
                        font-weight: 500;
                    }
                }

                .time-separator {
                    font-size: 1.2rem;
                    font-weight: 600;
                    color: var(--b3-theme-on-surface-light);
                    margin: 0 0.25rem;
                    align-self: center;
                }
            }

            .start-button {
                display: flex;
                align-items: center;
                gap: 0.4rem;
                min-height: 34px;
                padding: 6px 12px;
                border: 1px solid transparent;
                border-radius: 8px;
                background: var(--b3-theme-primary, Highlight);
                color: var(--b3-theme-on-primary, HighlightText);
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;

                &:hover:enabled {
                    background: color-mix(in srgb, var(--b3-theme-primary, Highlight) 88%, var(--b3-theme-on-background, CanvasText));
                }

                &:focus-visible {
                    outline: 2px solid var(--b3-theme-primary, Highlight);
                    outline-offset: 2px;
                }

                &:disabled {
                    border-color: var(--b3-border-color, ButtonBorder);
                    background: var(--b3-theme-surface, ButtonFace);
                    color: var(--b3-theme-on-surface-light, GrayText);
                    cursor: not-allowed;
                }

                :global(svg) {
                    font-size: 0.75rem;
                }
            }
        }
    }
    .content-display.mobile .content-not-started {
        box-sizing: border-box;
        gap: 4px;
        padding: 2px 4px;

        .countdown-header,
        .time-separator,
        .time-input-group .time-unit {
            display: none;
        }

        .countdown-input-container {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            width: min(100%, 232px);
            padding: 0;
        }

        .time-input-group {
            gap: 0;

            label {
                color: var(--b3-theme-on-background, CanvasText);
                line-height: 14px;
            }

            input {
                width: 100%;
                height: 44px;
                color: var(--b3-theme-on-background, CanvasText);
            }
        }

        .start-button {
            flex-shrink: 0;
            min-height: 44px;
            touch-action: manipulation;

            &:disabled {
                color: var(--hp-mobile-note-secondary, var(--b3-theme-on-background, CanvasText));
                border-color: color-mix(in srgb, var(--b3-theme-on-background, CanvasText) 32%, var(--b3-theme-surface, ButtonFace));
            }
        }
    }
</style>
