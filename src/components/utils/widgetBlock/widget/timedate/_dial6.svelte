<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import { subscribeSharedSecondClock } from "./sharedSecondClock";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        contentTypeJson?: string;
        plugin: any;
    }

    let { contentTypeJson = "{}", plugin }: Props = $props();

    let time = $state(new Date());

    let hours = $derived(time.getHours());
    let minutes = $derived(time.getMinutes());
    let seconds = $derived(time.getSeconds());

    let dial6ShowSecond: boolean = $state(true);
    let advancedEnabled: boolean = $state(false);

    let BGImgPath: string = $state("");

    onMount(() => {
        advancedEnabled = plugin.ADVANCED;
        if (!advancedEnabled) {
            return;
        }
        BGImgPath = `/plugins/siyuan-homepage/asset/clockImg/dial6.png`;

        try {
            const config = JSON.parse(contentTypeJson);
            if (config.type === "timedate" && config.data) {
                dial6ShowSecond = config.data?.dial6ShowSecond ?? true;
            }
        } catch (e) {
            console.warn("无法解析 contentTypeJson", e);
        }

        return subscribeSharedSecondClock((now) => {
            time = now;
        });
    });
</script>

{#if advancedEnabled}
    <svg viewBox="-50 -50 100 100">
        <image href={BGImgPath} x="-50" y="-50" width="100" height="100" />

        <!-- hour hand -->
        <line
            class="hour"
            y1="2"
            y2="-20"
            transform="rotate({30 * hours + minutes / 2})"
        />

        <!-- minute hand -->
        <line
            class="minute"
            y1="4"
            y2="-30"
            transform="rotate({6 * minutes + seconds / 10})"
        />

        {#if dial6ShowSecond}
            <!-- second hand -->
            <g transform="rotate({6 * seconds})">
                <line class="second" y1="10" y2="-38" />
                <line class="second-counterweight" y1="10" y2="2" />
            </g>
        {/if}
    </svg>
{:else}
    <div class="content-not-advanced">
        <AdvancedFeatureLock
            title={widgetMessage("widget.time.clock")}
            subtitle={widgetMessage("widget.time.showTheCurrentTimeInAChoiceOf")}
            icon="clock"
            features={[
                widgetMessage("widget.time.chooseAClockStyle"),
                widgetMessage("widget.time.analogDials"),
                widgetMessage("widget.time.showTheTimeOnTheHomepage")
            ]}
            highlights={[widgetMessage("widget.time.analogClock"), widgetMessage("widget.time.multipleStyles"), widgetMessage("widget.time.homepageDisplay")]}
            compact
        />
    </div>
{/if}

<style>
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

    svg {
        width: 100%;
        height: 100%;
    }

    .hour {
        stroke: #333;
    }

    .minute {
        stroke: #666;
    }

    .second,
    .second-counterweight {
        stroke: rgb(180, 0, 0);
    }

    .second-counterweight {
        stroke-width: 3;
    }
</style>
