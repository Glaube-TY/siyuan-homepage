<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    import { onMount } from "svelte";
    import KbMainPanel from "./kb-main-panel.svelte";
    import AdvancedFeatureLock from "@/components/utils/widgetBlock/widget/common/AdvancedFeatureLock.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
    } from "@/features/entitlement/homepage-entitlement";

    interface Props {
        plugin: any;
        placement?: "tab" | "dock" | "mobile";
        onOpenSettings?: () => void;
        onClose?: () => void;
    }

    let { plugin, placement = "tab", onOpenSettings, onClose }: Props = $props();

    let advanced = $state(getHomepageEntitlementSnapshot().advanced);

    onMount(() => {
        return subscribeHomepageEntitlement((snapshot) => {
            advanced = snapshot.advanced;
        });
    });
</script>

{#if advanced}
    <KbMainPanel {placement} {onOpenSettings} {onClose} onOpenWidgetSettings={() => { void plugin?.openKbSettingsDialog?.(); }} />
{:else}
    <div class="kb-premium-gate" class:dock={placement === "dock"} class:mobile={placement === "mobile"}>
        {#if placement === "mobile" && onClose}
            <button type="button" class="kb-premium-mobile-close" aria-label={translate("mobile.ai.closeKnowledgeBase")} onclick={onClose}>
                <SiyuanIcon name="close" size={20} />
            </button>
        {/if}
        <div class="kb-premium-lock-shell">
            <AdvancedFeatureLock
                title={translate("membership.aiKnowledgeBaseChat")}
                subtitle={translate("membership.knowledgeBaseIntro")}
                icon="notebrain"
                features={[
                    translate("ai.chat.askQuestionsAndSummarizeYourLocalKnowledgeBase"),
                    translate("ai.chat.useWebPagesAndSelectedSourcesAsContext"),
                    translate("ai.chat.workWithTasksDiaryEntriesAndQuickNotes"),
                    translate("ai.chat.reviewTheSourcesBehindAnswers"),
                ]}
                highlights={[
                    translate("ai.chat.knowledgeBaseChat"),
                    translate("ai.chat.webReading"),
                    translate("ai.chat.sourceCitations"),
                    translate("ai.chat.contextManagement"),
                ]}
                note={translate("membership.knowledgeBaseRequiresMembership")}
                compact={placement === "dock" || placement === "mobile"}
            />
        </div>
    </div>
{/if}

<style>
    .kb-premium-gate {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 32px;
        box-sizing: border-box;
        background: transparent;
        overflow: auto;
    }

    :global(.mobile-kb-chat-dialog .dialog-content) {
        padding: 0;
        overflow: hidden;
    }

    .kb-premium-gate.dock {
        padding: 12px;
        overflow: auto;
    }

    .kb-premium-gate.mobile {
        position: relative;
        align-items: stretch;
        padding: 60px 12px 12px;
        overflow: auto;
    }

    .kb-premium-mobile-close {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 44px;
        height: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--b3-border-color);
        border-radius: 12px;
        background: var(--b3-theme-surface);
        color: var(--b3-theme-on-surface);
        touch-action: manipulation;
    }

    .kb-premium-lock-shell {
        width: min(560px, calc(100% - 48px));
        max-width: 560px;
        min-width: 320px;
        box-sizing: border-box;
    }

    .kb-premium-lock-shell :global(.feature-lock) {
        width: 100%;
        box-sizing: border-box;
    }

    .kb-premium-gate.dock .kb-premium-lock-shell {
        width: 100%;
        min-width: 0;
        max-width: none;
    }

    .kb-premium-gate.mobile .kb-premium-lock-shell {
        width: 100%;
        min-width: 0;
        max-width: none;
    }

    .kb-premium-gate.dock :global(.feature-lock),
    .kb-premium-gate.mobile :global(.feature-lock) {
        width: 100%;
    }

    @media (max-width: 520px) {
        .kb-premium-lock-shell {
            width: 100%;
            min-width: 0;
        }
    }
</style>
