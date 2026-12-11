<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import AccountingIcon from "./AccountingIcon.svelte";
    import type { AccountingIconName } from "./accountingIconTypes";
    const { t: workspaceMessage } = useI18n();

    interface IconOption {
        key: AccountingIconName;
        label: string;
    }

    const ICON_OPTIONS: IconOption[] = [
        { key: "utensils", label: workspaceMessage("workspaces.money.seedCategory.catering") },
        { key: "coffee", label: workspaceMessage("workspaces.money.coffee") },
        { key: "apple", label: workspaceMessage("workspaces.money.iconFruit") },
        { key: "shoppingBag", label: workspaceMessage("workspaces.money.seedCategory.shopping") },
        { key: "shirt", label: workspaceMessage("workspaces.money.iconClothing") },
        { key: "smartphone", label: workspaceMessage("workspaces.money.iconElectronics") },
        { key: "tv", label: workspaceMessage("workspaces.money.appliances") },
        { key: "home", label: workspaceMessage("workspaces.money.home") },
        { key: "car", label: workspaceMessage("workspaces.money.transport") },
        { key: "train", label: workspaceMessage("workspaces.money.iconTransport") },
        { key: "wifi", label: workspaceMessage("workspaces.money.iconCommunications") },
        { key: "plane", label: workspaceMessage("workspaces.money.seedCategory.travel") },
        { key: "tent", label: workspaceMessage("workspaces.money.camping") },
        { key: "mountain", label: workspaceMessage("workspaces.money.outdoors") },
        { key: "bookOpen", label: workspaceMessage("workspaces.money.seedCategory.study") },
        { key: "gamepad2", label: workspaceMessage("widget.news.sources.games") },
        { key: "music", label: workspaceMessage("workspaces.money.iconMusic") },
        { key: "clapperboard", label: workspaceMessage("workspaces.money.filmAndTv") },
        { key: "building2", label: workspaceMessage("workspaces.money.seedCategory.housing") },
        { key: "dumbbell", label: workspaceMessage("workspaces.money.seedCategory.sports") },
        { key: "gift", label: workspaceMessage("workspaces.money.iconGifts") },
        { key: "stethoscope", label: workspaceMessage("workspaces.money.iconHealthcare") },
        { key: "baby", label: workspaceMessage("workspaces.money.childcare") },
        { key: "pawPrint", label: workspaceMessage("workspaces.money.pets") },
        { key: "briefcase", label: workspaceMessage("workspaces.money.seedCategory.salary") },
        { key: "award", label: workspaceMessage("workspaces.money.seedCategory.bonus") },
        { key: "hand", label: workspaceMessage("workspaces.money.seedCategory.parttime") },
        { key: "receipt", label: workspaceMessage("workspaces.money.seedCategory.reimbursement") },
        { key: "piggyBank", label: workspaceMessage("workspaces.money.savings") },
        { key: "coins", label: workspaceMessage("workspaces.money.iconFinances") },
        { key: "banknote", label: workspaceMessage("workspaces.money.iconCash") },
        { key: "landmark", label: workspaceMessage("workspaces.money.bank") },
        { key: "trendingUp", label: workspaceMessage("workspaces.money.seedCategory.investment") },
        { key: "wallet", label: workspaceMessage("workspaces.money.wallet") },
        { key: "moreHorizontal", label: workspaceMessage("workspaces.money.seedCategory.miscellaneous") },
        { key: "arrowRightLeft", label: workspaceMessage("workspaces.money.transfer") },
    ];

    interface Props {
        value: AccountingIconName;
        onChange: (iconKey: AccountingIconName) => void;
        onClose: () => void;
    }

    let { value, onChange, onClose }: Props = $props();
</script>

<div class="ac-icon-picker" role="dialog" aria-label={workspaceMessage("workspaces.money.chooseIcon")}>
    <div class="ac-icon-picker-header">
        <span>{workspaceMessage("workspaces.money.chooseIcon")}</span>
        <button class="ac-icon-picker-close" onclick={onClose}>×</button>
    </div>
    <div class="ac-icon-picker-grid">
        {#each ICON_OPTIONS as opt (opt.key)}
            <button
                class="ac-icon-option"
                class:selected={value === opt.key}
                onclick={() => { onChange(opt.key); onClose(); }}
                title={opt.label}
            >
                <AccountingIcon name={opt.key} size={22} />
                <span class="ac-icon-option-label">{opt.label}</span>
            </button>
        {/each}
    </div>
</div>

<style lang="scss">
    .ac-icon-picker {
        min-width: 320px;
        max-width: 400px;
        max-height: calc(100vh - 32px);
        max-height: calc(100dvh - 32px);
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 0.75rem;
        border: 1px solid var(--b3-border-color);
        border-radius: 12px;
        background: var(--b3-theme-background);
        box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    }

    .ac-icon-picker-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.6rem;
        font-weight: 600;
        font-size: 0.88rem;
    }

    .ac-icon-picker-close {
        border: none;
        background: transparent;
        cursor: pointer;
        font-size: 1.2rem;
        color: var(--b3-theme-on-surface-light);
        padding: 0.2rem 0.4rem;
        border-radius: 4px;
    }

    .ac-icon-picker-grid {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 0.35rem;
    }

    .ac-icon-option {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.2rem;
        padding: 0.4rem 0.2rem;
        border: 1.5px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: var(--b3-theme-on-surface-light);
        cursor: pointer;
        font: inherit;
        transition: all 0.12s;
    }

    .ac-icon-option:hover {
        background: color-mix(in srgb, var(--b3-theme-primary) 6%, transparent);
    }

    .ac-icon-option.selected {
        border-color: var(--b3-theme-primary);
        background: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
        color: var(--b3-theme-primary);
    }

    .ac-icon-option-label {
        font-size: 0.6rem;
        line-height: 1.1;
        text-align: center;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 100%;
    }
</style>
