<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import type { HomepageStatusModel } from "../../api/types";

    const { t } = useI18n();
    interface Props { status: HomepageStatusModel; }
    let { status }: Props = $props();
</script>

<div class="hp-status" data-hp-context-region="status" data-hp-status-state={status.runtimeState}>
    <div class="hp-status__text" class:hp-status__text--error={Boolean(status.errorMessage)}>{status.text}</div>
    <button class="hp-status__refresh" class:hp-status__refresh--active={status.refreshing} type="button" title={t("shell.refreshStatusText")} aria-label={t("shell.refreshStatusText")} disabled={status.refreshing || status.runtimeState === "generating"} onclick={() => void status.refresh()}>
        <SiyuanIcon name="refresh" size={14} />
    </button>
</div>
