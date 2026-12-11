<script lang="ts">
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageThemeRegion from "../../components/HomepageThemeRegion.svelte";
    import HomepageTopHeader from "../../components/shared/HomepageTopHeader.svelte";
    import HomepageSections from "../../components/shared/HomepageSections.svelte";
    import "./hand-drawn.scss";
    import "./widgets/index.scss";

    let { identity, banner, status, actions, sections, regions, topLayout }: HomepageThemeProps = $props();
</script>

<div class="hp-theme hp-theme--hand-drawn">
    <div class="hp-sketch-shell">
        <HomepageTopHeader {identity} {banner} {status} {actions} {topLayout} class="hp-sketch-header" />

        <HomepageSections {sections} />

        <main class="hp-sketch-content">
            <HomepageThemeRegion name="workspace" {regions} class="hp-sketch-workspace" />
        </main>

        <HomepageThemeRegion name="footer" {regions} class="hp-sketch-footer" contextRegion="footer" />
    </div>
</div>
