<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    interface Props {
        failed?: boolean;
        mode?: "initial" | "theme" | "section";
        themeName?: string;
        sectionName?: string;
        progress?: number;
        detail?: string;
    }

    let {
        failed = false,
        mode = "initial",
        themeName = "",
        sectionName = "",
        progress,
        detail = "",
    }: Props = $props();
    const normalizedProgress = $derived(
        typeof progress === "number" ? Math.max(0, Math.min(100, Math.round(progress))) : undefined,
    );
</script>

<div
    class="hp-initial-load-overlay"
    class:hp-initial-load-overlay--failed={failed}
    class:hp-initial-load-overlay--theme-transition={mode === "theme"}
    class:hp-initial-load-overlay--section={mode === "section"}
    role={failed ? "alert" : "status"}
    aria-live={failed ? "assertive" : "polite"}
    aria-busy={!failed}
>
    <div class="hp-initial-load-overlay__panel">
        <div class="hp-initial-load-overlay__copy">
            <strong>{failed ? translate("shell.feedback.couldNotLoadTheHomepage") : mode === "theme" ? translate("shell.feedback.switchingTheme") : mode === "section" ? translate("shell.feedback.loadingSection") : translate("shell.feedback.preparingTheHomepage")}</strong>
            <span>
                {failed
                    ? (detail ? translate("shell.feedback.existingWidgetsAndLayoutsAreKept", { detail: (detail) ?? "" }) : translate("shell.feedback.closeAndReopenTheHomepageTabYourWidgetsAndLayouts"))
                    : mode === "theme"
                        ? translate("shell.feedback.settingUpForTheFirstTimeYourWidgetsAndLayouts", { value: (themeName || "主页主题") ?? "" })
                        : mode === "section"
                            ? translate("shell.feedback.preparingWidgetsIn", { value: (sectionName || "分区") ?? "" })
                            : detail || translate("shell.feedback.restoringTheThemeAndWidgetLayout")}
            </span>
        </div>

        {#if !failed}
            <div
                class="hp-initial-load-overlay__progress"
                class:hp-initial-load-overlay__progress--indeterminate={normalizedProgress === undefined}
                role="progressbar"
                aria-label={mode === "theme" ? translate("shell.feedback.themeSwitchProgress") : mode === "section" ? translate("shell.feedback.sectionLoadingProgress") : translate("shell.feedback.homepageLoadingProgress")}
                aria-valuemin={normalizedProgress === undefined ? undefined : 0}
                aria-valuemax={normalizedProgress === undefined ? undefined : 100}
                aria-valuenow={normalizedProgress}
            ><span style:width={normalizedProgress === undefined ? undefined : `${normalizedProgress}%`}></span></div>
        {/if}
    </div>
</div>
