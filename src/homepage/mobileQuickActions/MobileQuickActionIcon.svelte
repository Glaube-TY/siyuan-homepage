<script lang="ts">
    import Bot from "@lucide/svelte/icons/bot";
    import Headphones from "@lucide/svelte/icons/headphones";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import AccountingIcon from "@/components/utils/widgetBlock/widget/accounting/AccountingIcon.svelte";

    let { name = "open" }: { name?: string } = $props();
</script>

{#if name === "wallet"}
    <AccountingIcon name="wallet" size={18} />
{:else if name === "headphones"}
    <Headphones size={19} strokeWidth={2.2} />
{:else if name === "iconNotebrain"}
    <Bot size={19} color="var(--b3-theme-on-background)" />
{:else}
    <SiyuanIcon {name} size={18} />
{/if}
