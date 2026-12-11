<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import ImageSourceSetting from "../../shared/ImageSourceSetting.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import PremiumSelect, { type PremiumSelectOption } from "@/components/utils/shared/PremiumSelect.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";
    import { isPremiumDailyQuoteMode } from "@/features/entitlement/homepage-premium-features";
    import {
        DAILY_QUOTE_AI_PROMPT_MAX_LENGTH,
        DEFAULT_DAILY_QUOTE_AI_PROMPT,
    } from "./dailyQuoteAiConfig";
    const { t: widgetMessage } = useI18n();

    interface Props {
        advancedEnabled?: boolean;
        dailyQuoteMode?: string;
        dailyQuoteFontSize?: number;
        dailyQuoteSource?: string;
        customDailyQuoteContent?: string;
        dailyQuoteAiPrompt?: string;
        dailyQuoteAiUseMemory?: boolean;
        dailyQuoteBgSelect?: string;
        dailyQuoteRemoteBg?: string;
        dailyQuoteLocalBg?: string;
    }

    let {
        advancedEnabled = false,
        dailyQuoteMode = $bindable("custom"),
        dailyQuoteFontSize = $bindable(1),
        dailyQuoteSource = $bindable("classic"),
        customDailyQuoteContent = $bindable(""),
        dailyQuoteAiPrompt = $bindable(DEFAULT_DAILY_QUOTE_AI_PROMPT),
        dailyQuoteAiUseMemory = $bindable(true),
        dailyQuoteBgSelect = $bindable("remote"),
        dailyQuoteRemoteBg = $bindable("https://images.unsplash.com/photo-1506905925346-21bda4d32df4?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=2070&q=80"),
        dailyQuoteLocalBg = $bindable("")
    }: Props = $props();

    const DAILY_QUOTE_MODE_OPTIONS: readonly Pick<PremiumSelectOption, "value" | "label">[] = [
        { value: "custom", label: widgetMessage("widget.news.customText") },
        { value: "ai", label: widgetMessage("widget.news.aiGenerated") },
        { value: "remote", label: widgetMessage("widget.news.dailyQuoteApi") },
    ];

    function getDailyQuoteModeOptions(): PremiumSelectOption[] {
        return DAILY_QUOTE_MODE_OPTIONS.map((option) => {
            const requiresAdvanced = isPremiumDailyQuoteMode(option.value);
            return requiresAdvanced
                ? { ...option, requiresAdvanced: true, disabled: !advancedEnabled }
                : option;
        });
    }
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.news.dailyQuoteMode")}>
        <PremiumSelect
            bind:value={dailyQuoteMode}
            options={getDailyQuoteModeOptions()}
            ariaLabel={widgetMessage("widget.news.dailyQuoteMode")}
            size="sm"
        />
    </SettingRow>

    <SettingRow title={widgetMessage("widget.time.fontSize2")}>
        <input type="number" bind:value={dailyQuoteFontSize} class="control-xs" />
    </SettingRow>
</SettingSection>

{#if dailyQuoteMode === "remote"}
    {#if advancedEnabled}
        <SettingSection>
            <SettingRow title={widgetMessage("widget.news.source")} premium>
                <select bind:value={dailyQuoteSource} class="control-md">
                    <option value="classic">{widgetMessage("widget.news.todaySQuote")}</option>
                    <option value="celebrity">{widgetMessage("widget.news.famousQuotes")}</option>
                    <option value="emotion">{widgetMessage("widget.news.quotesAboutRelationships")}</option>
                    <option value="gaoxiao">{widgetMessage("widget.news.humorousQuotes")}</option>
                    <option value="pyq">{widgetMessage("widget.news.momentsQuotes")}</option>
                    <option value="straybirdsZH">{widgetMessage("widget.news.strayBirdsChinese")}</option>
                    <option value="straybirdsEN">{widgetMessage("widget.news.strayBirdsEnglish")}</option>
                    <option value="lovegarden">{widgetMessage("widget.news.ipartmentQuotes")}</option>
                </select>
            </SettingRow>
        </SettingSection>
    {:else}
        <AdvancedFeatureLock
            title={widgetMessage("widget.news.dailyQuoteApi")}
            subtitle={widgetMessage("widget.news.loadQuotesFromAChoiceOfOnlineSources")}
            icon="format"
            features={[
                widgetMessage("widget.news.chooseFromSeveralQuoteSources"),
                widgetMessage("widget.news.famousQuotesAndRelationshipQuotes"),
                widgetMessage("widget.news.browseQuotesForIdeas")
            ]}
            highlights={[widgetMessage("widget.news.dailyQuoteApi"), widgetMessage("widget.news.multipleSources"), widgetMessage("widget.news.inspiration")]}
        />
    {/if}
{:else if dailyQuoteMode === "ai"}
    {#if advancedEnabled}
        <SettingSection>
            <SettingRow title={widgetMessage("widget.news.instructionsForAi")} description={widgetMessage("widget.news.describeTheToneAndStyleOfTheQuote")} premium>
                <textarea
                    bind:value={dailyQuoteAiPrompt}
                    maxlength={DAILY_QUOTE_AI_PROMPT_MAX_LENGTH}
                    rows="4"
                ></textarea>
            </SettingRow>
            <SettingRow
                title={widgetMessage("widget.news.useGlobalMemory")}
                description={widgetMessage("widget.news.useAiCenterSGlobalMemoryToTailor")}
                premium
            >
                <input type="checkbox" class="b3-switch fn__flex-center" bind:checked={dailyQuoteAiUseMemory} />
            </SettingRow>
            <SettingRow
                title={widgetMessage("widget.news.modelAndCache")}
                description={widgetMessage("widget.news.usesTheDefaultModelInAiCenterGenerates")}
                premium
            >
                <span class="daily-quote-ai-info">{widgetMessage("widget.news.useTheAiCenterDefaultModel")}</span>
            </SettingRow>
        </SettingSection>
    {:else}
        <AdvancedFeatureLock
            title={widgetMessage("widget.news.aiDailyQuote")}
            subtitle={widgetMessage("widget.news.generateAPersonalizedQuoteEachDayWithAi")}
            icon="quote"
            features={[widgetMessage("widget.news.generateOnceDaily"), widgetMessage("widget.news.personalizeWithGlobalMemory"), widgetMessage("widget.news.regenerateOnDemand")]}
            highlights={[widgetMessage("widget.news.aiGenerated"), widgetMessage("widget.news.globalMemory"), widgetMessage("widget.news.dailyCache")]}
        />
    {/if}
{:else}
    <SettingSection>
        <SettingRow title={widgetMessage("widget.news.customText2")} description={widgetMessage("widget.news.oneQuotePerLine")}>
            <textarea bind:value={customDailyQuoteContent}></textarea>
        </SettingRow>
    </SettingSection>
{/if}

<ImageSourceSetting
    title={widgetMessage("widget.time.backgroundSettings")}
    bind:source={dailyQuoteBgSelect}
    bind:remoteUrl={dailyQuoteRemoteBg}
    bind:localDataUrl={dailyQuoteLocalBg}
    remotePlaceholder={widgetMessage("widget.time.enterARemoteImageUrl")}
    previewAlt={widgetMessage("widget.news.dailyQuoteBackgroundPreview")}
/>

<p>{widgetMessage("widget.news.ifASourceStopsWorkingReportItTo")}</p>

<style lang="scss">
    textarea {
        width: 100%;
        min-height: 100px;
        padding: 0.5rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 4px;
        background: var(--b3-theme-background);
        font-family: inherit;
        resize: vertical;
    }

    .daily-quote-ai-info {
        color: var(--b3-theme-on-surface);
        font-size: 12px;
    }
</style>
