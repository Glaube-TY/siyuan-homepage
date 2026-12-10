<script lang="ts">
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import AdvancedFeatureLock from "../common/AdvancedFeatureLock.svelte";

    interface Props {
        advancedEnabled?: boolean;
        statisticalCardTitle?: string;
        statisticalCardTitleSize?: number;
        statisticalCardTitleColor?: string;
        statisticalCardTitleColorCustom?: boolean;
        statisticalCardContent?: string;
        statisticalCardCountSize?: number;
        statisticalCardCountColor?: string;
        statisticalCardCountColorCustom?: boolean;
        customSQLCount?: string;
    }

    let {
        advancedEnabled,
        statisticalCardTitle = $bindable(),
        statisticalCardTitleSize = $bindable(),
        statisticalCardTitleColor = $bindable(),
        statisticalCardTitleColorCustom = $bindable(false),
        statisticalCardContent = $bindable(),
        statisticalCardCountSize = $bindable(),
        statisticalCardCountColor = $bindable(),
        statisticalCardCountColorCustom = $bindable(false),
        customSQLCount = $bindable()
    }: Props = $props();
</script>

{#if advancedEnabled}
    <SettingSection title="标题设置">
        <SettingRow title="标题文字">
            <input
                type="text"
                bind:value={statisticalCardTitle}
                class="control-full"
            />
        </SettingRow>

        <SettingRow title="标题大小">
            <input
                type="number"
                bind:value={statisticalCardTitleSize}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title="标题颜色">
            <input type="color" aria-label="标题颜色" bind:value={statisticalCardTitleColor} onchange={() => (statisticalCardTitleColorCustom = true)} />
            <button type="button" class="b3-button b3-button--text" onclick={() => {
                statisticalCardTitleColor = "#000000";
                statisticalCardTitleColorCustom = false;
            }}>跟随主题</button>
        </SettingRow>
    </SettingSection>

    <SettingSection title="统计内容">
        <SettingRow title="统计类型">
            <select bind:value={statisticalCardContent} class="control-md">
                <option value="notebooksCount">笔记本数</option>
                <option value="docsCount">文档数</option>
                <option value="blocksCount">块数</option>
                <option value="wordsCount">字数</option>
                <option value="tasksCount">任务数</option>
                <option value="doneTasksCount">已完成任务数</option>
                <option value="undoneTasksCount">未完成任务数</option>
                <option value="dailyNotesCount">日记数</option>
                <option value="tagsCount">标签数</option>
                <option value="citationCount">引用块数量</option>
                <option value="codeBlocksCount">代码数</option>
                <option value="mathBlocksCount">公式数</option>
                <option value="headingBlocksCount">标题块数量</option>
                <option value="paragraphBlocksCount">段落块数量</option>
                <option value="dueTodayTasksCount">今日截止任务</option>
                <option value="overdueTasksCount">已逾期任务</option>
                <option value="highPriorityTasksCount">高优先级任务</option>
                <option value="unscheduledTasksCount">未排期任务</option>
                <option value="customSQLCount">SQL 查询结果数</option>
            </select>
        </SettingRow>
    </SettingSection>

    <SettingSection title="数字样式">
        <SettingRow title="数字大小">
            <input
                type="number"
                bind:value={statisticalCardCountSize}
                class="control-xs"
            />
        </SettingRow>

        <SettingRow title="数字颜色">
            <input type="color" aria-label="数字颜色" bind:value={statisticalCardCountColor} onchange={() => (statisticalCardCountColorCustom = true)} />
            <button type="button" class="b3-button b3-button--text" onclick={() => {
                statisticalCardCountColor = "#000000";
                statisticalCardCountColorCustom = false;
            }}>跟随主题</button>
        </SettingRow>
    </SettingSection>

    {#if statisticalCardContent === "customSQLCount"}
        <SettingSection title="自定义 SQL">
            <SettingRow title="SQL 查询语句">
                <textarea bind:value={customSQLCount}></textarea>
            </SettingRow>
        </SettingSection>
    {/if}
{:else}
    <AdvancedFeatureLock
        title="统计卡片"
        subtitle="数据统计可视化，直观展示关键指标。"
        icon="barChart"
        features={[
            "数据统计可视化",
            "自定义统计维度",
            "适合数据追踪和展示"
        ]}
        highlights={["数据可视化", "自定义维度", "关键指标"]}
    />
{/if}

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
</style>
