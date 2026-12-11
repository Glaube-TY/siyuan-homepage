<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { parseConstellationPercentage } from "./constellationShared";
    const { t: widgetMessage } = useI18n();

    interface Props {
        data: Record<string, any>;
        mobile?: boolean;
        classicDesktop?: boolean;
    }

    let { data, mobile = false, classicDesktop = false }: Props = $props();

    const indexItems = [
        { key: "all", label: widgetMessage("widget.news.overallScore") },
        { key: "health", label: widgetMessage("widget.news.healthScore") },
        { key: "love", label: widgetMessage("widget.news.loveScore") },
        { key: "money", label: widgetMessage("widget.news.moneyScore") },
        { key: "work", label: widgetMessage("widget.news.careerScore") },
    ] as const;

    const detailItems = [
        { key: "all", label: widgetMessage("widget.news.overallOutlook") },
        { key: "health", label: widgetMessage("widget.news.healthOutlook") },
        { key: "love", label: widgetMessage("widget.news.loveOutlook") },
        { key: "money", label: widgetMessage("widget.news.moneyOutlook") },
        { key: "work", label: widgetMessage("widget.news.careerOutlook") },
    ] as const;

    function display(value: unknown): string {
        return value === undefined || value === null || value === "" ? "N/A" : String(value);
    }
</script>

<div class="fortune-card" class:mobile>
    <section class="fortune-card1 fortune-metrics" aria-label={widgetMessage("widget.news.horoscopeScores")}>
        {#each indexItems as item}
            {@const score = display(data.index?.[item.key])}
            {@const progress = classicDesktop ? parseConstellationPercentage(data.index?.[item.key]) : null}
            <div class="fortune-item">
                {#if classicDesktop}
                    <span class="fortune-score"><strong>{item.label}</strong><b>{score === "N/A" ? "—" : score}</b></span>
                    {#if progress !== null}<progress value={progress} max="100" aria-label={item.label}></progress>{/if}
                {:else}
                    <span><strong>{item.label}</strong>：{score}</span>
                {/if}
            </div>
        {/each}
    </section>

    {#if classicDesktop && data.shortcomment}<blockquote class="fortune-summary">{String(data.shortcomment)}</blockquote>{/if}

    <section class="fortune-card1" aria-label={widgetMessage("widget.news.luckyDetails")}>
        <div class="fortune-item">
            <span><strong>{widgetMessage("widget.news.luckyColor")}</strong>：{display(data.luckycolor)}</span>
        </div>
        <div class="fortune-item">
            <span><strong>{widgetMessage("widget.news.luckyNumber")}</strong>：{display(data.luckynumber)}</span>
        </div>
        <div class="fortune-item">
            <span><strong>{widgetMessage("widget.news.compatibleSign")}</strong>：{display(data.luckyconstellation)}</span>
        </div>
        <div class="fortune-item">
            <span><strong>{widgetMessage("widget.news.todaySAdvice")}</strong>{widgetMessage("widget.news.do")} {display(data.todo?.yi)}{widgetMessage("widget.news.avoid")} {display(data.todo?.ji)}</span>
        </div>
        {#if !classicDesktop}
            <div class="fortune-item">
                <span><strong>{widgetMessage("widget.news.shortReading")}</strong>：{display(data.shortcomment)}</span>
            </div>
        {/if}
    </section>

    <section class="fortune-card2" aria-label={widgetMessage("widget.news.fullHoroscope")}>
        {#each detailItems as item}
            <article class="fortune-item">
                <h4>{item.label}</h4>
                <p>{display(data.fortunetext?.[item.key])}</p>
            </article>
        {/each}
    </section>
</div>

<style lang="scss">
    .fortune-card {
        display: flex;
        min-width: 0;
        flex-direction: column;
        gap: 1rem;
    }

    .fortune-card1,
    .fortune-card2 {
        display: grid;
        min-width: 0;
        grid-template-columns: minmax(0, 1fr);
        gap: 0.65rem;
    }

    .fortune-item {
        min-width: 0;
        padding: 0.65rem 0.75rem;
        overflow-wrap: anywhere;
        background-color: var(--b3-theme-surface);
        border-left: 3px solid var(--b3-theme-primary);
        border-radius: 8px;
        color: var(--b3-theme-on-surface);
        font-size: 14px;
        line-height: 1.45;
    }

    h4 {
        margin: 0 0 0.35rem;
        color: var(--b3-theme-on-surface);
        font-size: 15px;
        font-weight: 600;
    }

    p {
        margin: 0;
        color: var(--b3-theme-on-surface-light);
        line-height: 1.55;
    }

    @container constellation-widget (min-width: 520px) {
        .fortune-card1,
        .fortune-card2 {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    .fortune-card.mobile {
        gap: 8px;

        .fortune-card1,
        .fortune-card2 {
            gap: 6px;
        }

        .fortune-item {
            padding: 8px 10px;
            color: var(--b3-theme-on-background);
            font-size: 13px;
            line-height: 1.45;
        }

        h4 {
            color: var(--b3-theme-on-background);
            font-size: 14px;
        }

        p {
            color: var(--b3-theme-on-background);
        }
    }
</style>
