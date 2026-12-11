<script lang="ts">
    import type { HomepageThemeProps } from "../../api/types";
    import HomepageThemeRegion from "../../components/HomepageThemeRegion.svelte";
    import HomepageTopHeader from "../../components/shared/HomepageTopHeader.svelte";
    import HomepageSections from "../../components/shared/HomepageSections.svelte";
    import "./simple-test.scss";
    import "./widgets/index.scss";

    let { identity, banner, status, actions, sections, regions, topLayout }: HomepageThemeProps = $props();
</script>

<div class="hp-theme hp-theme--simple-test">
    <div class="hp-simple-shell">
        <HomepageTopHeader {identity} {banner} {status} {actions} {topLayout} class="hp-simple-header" />

        <HomepageSections {sections} />

        <main class="hp-simple-content">
            <HomepageThemeRegion name="workspace" {regions} class="hp-simple-workspace" />
        </main>
        <HomepageThemeRegion name="footer" {regions} class="hp-simple-footer" contextRegion="footer" />
    </div>
</div>
