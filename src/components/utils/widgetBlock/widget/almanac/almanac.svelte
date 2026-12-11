<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onMount } from "svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import { observeCompactDesktopWidget } from "@/homepage/theme/widgetPresentation/runtime";

    import Classic from "./_classic.svelte";
    import Tradition1 from "./_tradition1.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        plugin: any;
        contentTypeJson?: string;
        placement?: string;
    }

    let { plugin, contentTypeJson = "{}", placement }: Props = $props();
    const mobile = $derived(placement === "mobile");

    function parseContentTypeJson(raw: string): any {
        try {
            return JSON.parse(raw || "{}");
        } catch {
            return {};
        }
    }

    const parsedContent = $derived(parseContentTypeJson(contentTypeJson));
    const almanacStyle = $derived(parsedContent.data?.almanacStyle || "classic");

    let advancedEnabled = $state(false);
    let classicDesktop = $state(false);

    onMount(async () => {
        advancedEnabled = plugin.ADVANCED;
    });
</script>

<div class="content-display" use:observeCompactDesktopWidget={(classic) => { classicDesktop = classic; }}>
    {#if advancedEnabled}
        {#if almanacStyle === "classic"}
            <Classic {mobile} {classicDesktop}></Classic>
        {:else if almanacStyle === "tradition1"}
            <Tradition1 {mobile}></Tradition1>
        {:else}
            <div class="almanac-display">
                <div class="almanac-classic"></div>
            </div>
        {/if}
    {:else}
        <div class="content-not-advanced">
            <AdvancedFeatureLock
                title={widgetMessage("widget.almanac.title")}
                subtitle={widgetMessage("widget.media.showActivitiesFavoredOrAvoidedByTheTraditional")}
                icon="calendar"
                features={[
                    widgetMessage("widget.media.seeTheTraditionalDailyAlmanac"),
                    widgetMessage("widget.media.traditionalAndModernDisplays"),
                    widgetMessage("widget.media.forReadersInterestedInTheTraditionalCalendar")
                ]}
                highlights={[widgetMessage("widget.media.almanacActivities"), widgetMessage("widget.media.traditionalStyle"), widgetMessage("widget.media.updatesDaily")]}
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
        box-sizing: border-box;
        border-radius: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
    }

    .content-not-advanced {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
    }
</style>
