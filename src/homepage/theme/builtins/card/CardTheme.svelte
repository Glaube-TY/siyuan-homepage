<script lang="ts">
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageThemeRegion from "../../components/HomepageThemeRegion.svelte";
    import HomepageTopHeader from "../../components/shared/HomepageTopHeader.svelte";
    import HomepageSections from "../../components/shared/HomepageSections.svelte";
    import "./card.scss";
    import "./widgets/index.scss";

    let { identity, banner, status, actions, sections, regions, topLayout }: HomepageThemeProps = $props();
</script>

<div class="hp-theme hp-theme--card">
    <div class="hp-card-shell">
        <HomepageTopHeader {identity} {banner} {status} {actions} {topLayout} class="hp-card-header" />

        <div class="hp-card-sections-panel">
            <HomepageSections {sections} />
        </div>

        <main class="hp-card-content">
            <HomepageThemeRegion name="workspace" {regions} class="hp-card-workspace" />
        </main>

        <HomepageThemeRegion name="footer" {regions} class="hp-card-footer" contextRegion="footer" />
    </div>
</div>
