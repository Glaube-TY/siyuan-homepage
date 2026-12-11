<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    import { onMount } from "svelte";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { HOMEPAGE_MCP_DIARY_TASK_MUTATIONS, HOMEPAGE_MCP_DIARY_TASK_LOG_DELETE, HOMEPAGE_MCP_DIARY_TASK_MIGRATION, HOMEPAGE_MCP_DIARY_RECORD_DELETE, HOMEPAGE_MCP_DIARY_REVIEW_CONTENT } from "@/features/agent-platform/mcp-server/homepage-mcp-write-preview";
    import {
        getHomepageEntitlementSnapshot,
        subscribeHomepageEntitlement,
        type HomepageEntitlementSnapshot,
    } from "@/features/entitlement/homepage-entitlement";
    import {
        getHomepageMcpServerState,
        isHomepageMcpUnsupportedError,
        setHomepageMcpServerEnabled,
        setHomepageMcpWriteEnabled,
        getHomepageMcpPendingWrites,
        decideHomepageMcpWrite,
        type HomepageMcpWriteRequest,
        type HomepageMcpServerSnapshot,
    } from "@/features/agent-platform/mcp-server/homepage-mcp-server-client";

    interface Props {
        plugin: unknown;
    }

    let { plugin }: Props = $props();

    let snapshot = $state<HomepageMcpServerSnapshot | null>(null);
    let entitlement = $state<HomepageEntitlementSnapshot>(getHomepageEntitlementSnapshot());
    let loading = $state(true);
    let saving = $state(false);
    let refreshing = $state(false);
    let unsupported = $state(false);
    let errorMessage = $state("");
    let disposed = false;
    let requests = $state<HomepageMcpWriteRequest[]>([]);
    let now = $state(Date.now());

    let statusLabel = $derived(resolveStatusLabel(snapshot, loading, unsupported, entitlement.advanced));
    let toggleDisabled = $derived(loading || saving || refreshing || unsupported || !entitlement.advanced);
    let writeToggleDisabled = $derived(toggleDisabled || !snapshot?.active || !snapshot?.entitlementAvailable || snapshot?.status !== "enabled");

    onMount(() => {
        const unsubscribe = subscribeHomepageEntitlement((next) => {
            entitlement = next;
            void refresh();
        });
        const timer = setInterval(() => {
            now = Date.now();
            if (!loading && !saving && document.visibilityState !== "hidden") void refresh(true);
        }, 5_000);
        return () => {
            clearInterval(timer);
            disposed = true;
            unsubscribe();
        };
    });

    async function refresh(background = false): Promise<void> {
        if (refreshing) return;
        refreshing = true;
        if (!background) {
            loading = true;
            errorMessage = "";
        }
        try {
            const pending = await getHomepageMcpPendingWrites(plugin);
            const next = await getHomepageMcpServerState(plugin);
            if (disposed) return;
            snapshot = next;
            requests = pending;
            now = Date.now();
            unsupported = false;
        } catch (error) {
            if (disposed) return;
            if (isHomepageMcpUnsupportedError(error)) {
                snapshot = null;
                unsupported = true;
                errorMessage = "";
            } else {
                unsupported = false;
                snapshot = null;
                requests = [];
                errorMessage = translate("ai.mcp.couldNotReadExternalMcpStatusTryAgainLater");
            }
        } finally {
            if (!disposed) loading = false;
            refreshing = false;
        }
    }

    async function handleEnabledChange(event: Event): Promise<void> {
        const control = event.currentTarget as HTMLInputElement;
        const enabled = control.checked;
        control.checked = snapshot?.enabled === true;
        if (toggleDisabled) return;
        saving = true;
        errorMessage = "";
        try {
            snapshot = await setHomepageMcpServerEnabled(plugin, enabled);
            unsupported = false;
            await refresh(true);
        } catch (error) {
            if (isHomepageMcpUnsupportedError(error)) {
                snapshot = null;
                unsupported = true;
            } else {
                errorMessage = translate("ai.mcp.couldNotSaveExternalMcpSettingsTryAgainLater");
            }
        } finally {
            saving = false;
            control.checked = snapshot?.enabled === true;
        }
    }

    async function handleWriteEnabledChange(event: Event): Promise<void> {
        const control = event.currentTarget as HTMLInputElement;
        const enabled = control.checked;
        control.checked = snapshot?.writeEnabled === true;
        if (writeToggleDisabled) return;
        saving = true;
        errorMessage = "";
        try {
            snapshot = await setHomepageMcpWriteEnabled(plugin, enabled);
            if (enabled && !snapshot.writeActive) errorMessage = translate("ai.mcp.writeAccessIsOffTheMcpServerRemainsRead");
            await refresh(true);
        } catch {
            errorMessage = translate("ai.mcp.couldNotChangeWriteAccessRefreshStatusAndRetry");
        } finally {
            saving = false;
            control.checked = snapshot?.writeEnabled === true;
        }
    }

    async function handleDecision(confirmationId: string, approved: boolean): Promise<void> {
        if (saving || refreshing || !snapshot?.writeActive) return;
        saving = true;
        errorMessage = "";
        try {
            snapshot = await decideHomepageMcpWrite(plugin, confirmationId, approved);
            await refresh(true);
        } catch {
            errorMessage = translate("ai.mcp.theRequestMayHaveExpiredRefreshStatusAndRetry");
        } finally {
            saving = false;
        }
    }

    function requestDescription(request: HomepageMcpWriteRequest): string {
        const state = request.expiresAt <= now ? translate("ai.mcp.expired")
            : request.status === "approved" ? translate("ai.mcp.approvedWaitingForTheClientToRetry") : translate("ai.mcp.awaitingApproval");
        const seconds = Math.max(0, Math.ceil((request.expiresAt - now) / 1000));
        return new Date(request.requestedAt).toLocaleString()
            + " · " + translate("ai.mcp.confirmationExpires", { status: state, seconds });
    }

    function approvalLabel(request: HomepageMcpWriteRequest): string {
        if (request.toolName === "diary_task" && request.action === "manage_review" && request.operationName === HOMEPAGE_MCP_DIARY_REVIEW_CONTENT.name) return translate("ai.mcp.approveSavingReviewContent");
        if (request.toolName === "diary_task" && request.action === "manage_review") return request.details[6]?.value === "已完成" ? translate("ai.mcp.approveCompletingTheReview") : translate("ai.mcp.approveReopeningTheReview");
        if (request.toolName === "diary_task" && request.action === "manage_task" && request.operationName === HOMEPAGE_MCP_DIARY_TASK_MIGRATION.name) return translate("ai.mcp.approveMovingTheTask");
        if (request.toolName === "diary_task" && request.action === "manage_record" && request.operationName === HOMEPAGE_MCP_DIARY_RECORD_DELETE.name) return translate("ai.mcp.approveDeletingTheQuickEntry");
        if (request.toolName === "diary_task" && request.action === "manage_task" && request.operationName === HOMEPAGE_MCP_DIARY_TASK_LOG_DELETE.name) return translate("ai.mcp.approveLoggingAndDeleting");
        if (request.toolName === "diary_task" && request.action === "manage_task" && request.operationName === HOMEPAGE_MCP_DIARY_TASK_MUTATIONS.delete.name) return translate("ai.mcp.approveDeletingTheTask");
        if (request.toolName === "siyuan_database" && request.action === "clear_cell") return translate("ai.mcp.approveClearingValues");
        if (request.toolName === "siyuan_database" && request.action === "remove_rows") return translate("ai.mcp.approveRemovingRows");
        if (request.toolName === "siyuan_database" && request.action === "remove_key") return translate("ai.mcp.approveDeletingTheField");
        if (request.action === "homepage_anniversary.delete_permanently") return translate("ai.mcp.approvePermanentDeletion");
        if (request.action === "homepage_anniversary.delete_category") return translate("ai.mcp.approveDeletingTheCategory");
        return translate("ai.mcp.approve");
    }

    function resolveStatusLabel(
        current: HomepageMcpServerSnapshot | null,
        isLoading: boolean,
        isUnsupported: boolean,
        hasEntitlement: boolean,
    ): string {
        if (isUnsupported) return translate("ai.mcp.externalMcpIsUnavailableOnThisDevice");
        if (isLoading && !current) return translate("ai.mcp.initializing");
        if (!current) return translate("ai.mcp.unknownStatus");
        if (current.status === "initializing") return translate("ai.mcp.initializing");
        if (current.status === "error") return translate("ai.mcp.serverError");
        if (current.status === "locked") {
            return current.enabled && !hasEntitlement
                ? translate("ai.mcp.membershipUnavailablePreferenceKept")
                : translate("ai.mcp.membershipUnavailable");
        }
        if (current.status === "enabled") {
            return translate("ai.mcp.enabled", { value: String(current.capabilityCount), detail: String(current.expectedCapabilityCount) });
        }
        return translate("ai.mcp.disabled");
    }
</script>

<section class="mcp-server-center" aria-labelledby="homepage-mcp-heading">
    <header class="center-header">
        <div>
            <h3 id="homepage-mcp-heading">{translate("ai.settings.externalMcpServer")} <PremiumMark size={13} /></h3>
            <p>{translate("ai.mcp.externalMcpStartsInReadOnlyModeRunTimeWrite")}</p>
        </div>
    </header>

    <SettingSection title={translate("ai.mcp.serverSettings")}>
        <SettingRow
            title={translate("ai.mcp.enableMcpServer")}
            description={translate("ai.mcp.useSiyuanOauthForExternalMcpClientsAnAdministratorApi")}
        >
            <input
                class="b3-switch"
                type="checkbox"
                checked={snapshot?.enabled === true}
                disabled={toggleDisabled}
                aria-label={translate("ai.mcp.enableExternalMcpServer")}
                onchange={handleEnabledChange}
            />
        </SettingRow>

        <SettingRow
            title={translate("ai.mcp.allowWritesForThisRun")}
            description={translate("ai.mcp.offByDefaultWritesRequireReviewAndConfirmationForEach")}
        >
            <div class="status-control">
                <span aria-live="polite">{snapshot ? snapshot.writeActive ? translate("ai.mcp.writeAccessEnabled") : translate("ai.settings.readOnly") : translate("ai.mcp.unknownStatus")}</span>
                <input
                    class="b3-switch"
                    type="checkbox"
                    checked={snapshot?.writeEnabled === true}
                    disabled={writeToggleDisabled}
                    aria-label={translate("ai.mcp.allowWritesForThisRun")}
                    onchange={handleWriteEnabledChange}
                />
            </div>
        </SettingRow>

        <SettingRow title={translate("ai.mcp.serverStatus")} description={translate("ai.mcp.theKernelRuntimeManagesAndStoresServerStatus")}>
            <div class="status-control" aria-live="polite" aria-busy={loading || saving}>
                <span class:error={snapshot?.status === "error" || unsupported}>{statusLabel}</span>
                <button
                    type="button"
                    class="b3-button b3-button--small b3-button--outline"
                    onclick={() => void refresh()}
                    disabled={loading || saving}
                >
                    {translate("ai.mcp.refreshStatus")}
                </button>
            </div>
        </SettingRow>

        {#if errorMessage}
            <div class="state error" role="alert">{errorMessage}</div>
        {/if}
    </SettingSection>

    <SettingSection title={translate("ai.mcp.pendingWrites")}>
        {#each requests as request (request.confirmationId)}
            <article class="write-request" aria-label={request.operationName + translate("ai.mcp.review")}>
                <div class="write-request-info">
                    <h4>{request.operationName}</h4>
                    <p class="write-request-title">{request.targetName}</p>
                    {#if request.targetId}<p>{translate("ai.mcp.targetId")}{request.targetId}</p>{/if}
                    <p>{request.toolName === "siyuan_database" && request.action === "remove_key" ? translate("ai.mcp.affectedFieldsAndNonEmptyValues") : translate("ai.mcp.affectedRows")}：{request.affectedCount} {translate("settings.items")}</p>
                    {#each request.details as detail}
                        <p>{detail.label}：{detail.value}</p>
                    {/each}
                    <p class:danger-warning={approvalLabel(request) !== translate("ai.mcp.approve")}>{request.consequence}</p>
                    <p>{requestDescription(request)}</p>
                </div>
                <div class="status-control">
                    <button
                        type="button"
                        class="b3-button b3-button--small"
                        class:danger-action={approvalLabel(request) !== translate("ai.mcp.approve")}
                        disabled={saving || refreshing || !snapshot?.writeActive || request.status === "approved" || request.expiresAt <= now}
                        onclick={() => void handleDecision(request.confirmationId, true)}
                    >{approvalLabel(request)}</button>
                    <button
                        type="button"
                        class="b3-button b3-button--small b3-button--outline"
                        disabled={saving || refreshing || !snapshot?.writeActive || request.expiresAt <= now}
                        onclick={() => void handleDecision(request.confirmationId, false)}
                    >{translate("ai.mcp.reject")}</button>
                </div>
            </article>
        {:else}
            <p class="state" role="status">{translate("ai.mcp.noRequestsAwaitingApproval")}</p>
        {/each}
    </SettingSection>
</section>

<style>
    .mcp-server-center {
        display: grid;
        gap: 14px;
    }

    .center-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--b3-border-color);
    }

    .center-header h3 {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin: 0 0 5px;
        color: var(--b3-theme-on-surface);
        font-size: 15px;
    }

    .center-header p {
        max-width: 680px;
        margin: 0;
        color: var(--b3-theme-on-surface-light);
        font-size: 12px;
        line-height: 1.55;
    }

    .write-request {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 1rem;
        padding: 0.75rem 0;
    }

    .write-request + .write-request {
        border-top: 1px solid var(--b3-border-color);
    }

    .write-request-info {
        flex: 1 1 220px;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .write-request-info h4,
    .write-request-info p {
        margin: 0;
        font-size: 12px;
        line-height: 1.5;
        color: var(--b3-theme-on-surface-light);
    }

    .write-request-info h4,
    .write-request-info .write-request-title {
        font-size: 14px;
        color: var(--b3-theme-on-surface);
    }

    .status-control {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        min-width: 0;
    }

    .status-control span {
        color: var(--b3-theme-on-surface);
        font-size: 12px;
        text-align: right;
    }

    .status-control span.error,
    .state.error {
        color: var(--b3-theme-error);
    }

    .write-request-info .danger-warning {
        color: var(--b3-theme-error);
        font-weight: 600;
    }

    .danger-action {
        background: var(--b3-theme-error);
        color: var(--b3-theme-on-error, #fff);
    }

    .state.error {
        padding: 8px 0 0;
        font-size: 12px;
    }

    @media (max-width: 640px) {
        .status-control {
            justify-content: flex-start;
            flex-wrap: wrap;
        }

        .status-control span {
            text-align: left;
        }
    }
    @media (max-width: 480px) {
        .mcp-server-center :global(.setting-row__info) {
            flex-basis: auto;
        }
    }
</style>
