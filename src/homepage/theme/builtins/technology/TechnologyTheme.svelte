<script lang="ts">
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageThemeRegion from "../../components/HomepageThemeRegion.svelte";
    import HomepageTopHeader from "../../components/shared/HomepageTopHeader.svelte";
    import HomepageSections from "../../components/shared/HomepageSections.svelte";
    import "./technology.scss";
    import "./widgets/index.scss";

    let { identity, banner, status, actions, sections, regions, topLayout }: HomepageThemeProps = $props();
</script>

<div class="hp-theme hp-theme--technology">
    <div class="hp-tech-shell">
        <HomepageTopHeader {identity} {banner} {status} {actions} {topLayout} class="hp-tech-header" />

        <div class="hp-tech-sections"><HomepageSections {sections} /></div>
        <main class="hp-tech-content"><HomepageThemeRegion name="workspace" {regions} class="hp-tech-workspace" /></main>
        <HomepageThemeRegion name="footer" {regions} class="hp-tech-footer" contextRegion="footer" />
    </div>
</div>
