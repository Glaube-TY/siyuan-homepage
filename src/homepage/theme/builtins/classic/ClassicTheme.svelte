<script lang="ts">
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageThemeRegion from "../../components/HomepageThemeRegion.svelte";
    import HomepageTopHeader from "../../components/shared/HomepageTopHeader.svelte";
    import HomepageSections from "../../components/shared/HomepageSections.svelte";
    import "./classic.scss";
    import "./widgets/index.scss";

    let { identity, banner, status, actions, sections, regions, topLayout }: HomepageThemeProps = $props();
</script>

<div class="hp-theme hp-theme--classic">
    <HomepageTopHeader {identity} {banner} {status} {actions} {topLayout} class="hp-classic-header" />

    <HomepageSections {sections} />
    <HomepageThemeRegion name="workspace" {regions} class="hp-classic-workspace" />
    <HomepageThemeRegion name="footer" {regions} class="hp-classic-footer" contextRegion="footer" />
</div>
