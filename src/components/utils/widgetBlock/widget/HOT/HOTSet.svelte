<script lang="ts">
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { hotSourceCategories } from "./hotSourceCategories";

    interface Props {
        hotSource: string;
    }

    let { hotSource = $bindable() }: Props = $props();
</script>

<SettingSection>
    <SettingRow title="热搜平台">
        <select bind:value={hotSource} class="control-md">
            {#each hotSourceCategories as category}
                <optgroup label={category.category}>
                    {#each category.sources as source}
                        <option value={source.value}>{source.label}</option>
                    {/each}
                </optgroup>
            {/each}
        </select>
    </SettingRow>
</SettingSection>
<p>注：若某一热搜来源失效请联系我更新~</p>
