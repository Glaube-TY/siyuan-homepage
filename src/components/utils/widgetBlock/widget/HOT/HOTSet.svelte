<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { hotSourceCategories } from "./hotSourceCategories";
    const { t: widgetMessage } = useI18n();

    interface Props {
        hotSource: string;
    }

    let { hotSource = $bindable() }: Props = $props();
</script>

<SettingSection>
    <SettingRow title={widgetMessage("widget.news.trendingSource")}>
        <select bind:value={hotSource} class="control-md">
            {#each hotSourceCategories as category}
                <optgroup label={widgetMessage(category.categoryKey)}>
                    {#each category.sources as source}
                        <option value={source.value}>{"labelKey" in source ? widgetMessage(source.labelKey) : source.label}</option>
                    {/each}
                </optgroup>
            {/each}
        </select>
    </SettingRow>
</SettingSection>
<p>{widgetMessage("widget.news.ifATrendingSourceStopsWorkingReportIt")}</p>
