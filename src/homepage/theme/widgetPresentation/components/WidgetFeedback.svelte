<script lang="ts">
    interface Props {
        title: string;
        detail?: string;
        failed?: boolean;
        loading?: boolean;
        actionLabel?: string;
        onAction?: () => void;
    }

    let { title, detail = "", failed = false, loading = false, actionLabel = "重试", onAction }: Props = $props();
</script>

<div class="hp-widget-feedback" role={failed ? "alert" : "status"} aria-busy={loading}>
    <strong>{title}</strong>
    {#if detail}<p>{detail}</p>{/if}
    {#if onAction}<button type="button" disabled={loading} onclick={onAction}>{actionLabel}</button>{/if}
</div>
