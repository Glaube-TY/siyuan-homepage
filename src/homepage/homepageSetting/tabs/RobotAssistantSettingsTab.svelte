<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    const translate = useI18n().t;
    import { onMount, onDestroy } from "svelte";
    import { showMessage } from "siyuan";
    import QRCode from "qrcode";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import RemoteAgentSessionsDialog from "../dialogs/RemoteAgentSessionsDialog.svelte";
    import RobotMessageLogDialog from "../dialogs/RobotMessageLogDialog.svelte";
    import { RobotKernelBridge, type KernelBridgeStatus } from "@/features/robot-assistant/runtime/robot-kernel-bridge";
    import { syncRobotAgentRuntimeConfig } from "@/features/robot-assistant/runtime/robot-agent-config-sync";
    import { RobotSettingsClient, type RobotStatusSnapshot } from "@/features/robot-assistant/settings/robot-settings-client";
    import { createDefaultRobotAssistantSettings, type RobotAssistantSettings, type RobotRuntimeOwner } from "@/features/robot-assistant/settings/robot-settings-types";
    import type { RobotProviderId } from "@/features/robot-assistant/contracts/robot-provider";
    import { getKbSettings, KB_SETTINGS_CHANGED_EVENT } from "@/features/kb/services/settings/kb-settings-service";
    import { buildChatModelOptions } from "@/features/kb/services/settings/chat-model-options";
    import { buildChatModelKey, type ChatModelOption } from "@/features/kb/types/chat-model-selection";
    import type { RobotAssistantSubTab } from "../robotAssistantTabs";

    interface Props {
        plugin: any;
        advancedEnabled: boolean;
        activeSubTab: RobotAssistantSubTab;
    }
    let { plugin, advancedEnabled, activeSubTab }: Props = $props();

    let client = $state<RobotSettingsClient | null>(null);
    let kernelBridge: RobotKernelBridge | null = null;
    let settings = $state<RobotAssistantSettings>(structuredClone(createDefaultRobotAssistantSettings()));
    let statusText = $state(translate("widget.media.disconnected"));
    let modelText = $state(translate("widget.media.notConfigured"));
    let runtimeDevice = $state<RobotRuntimeOwner | null>(null);
    let kernelStatus = $state<KernelBridgeStatus>("unavailable");
    let bootstrapState = $state<string>("idle");
    let loading = $state(true);
    let saving = $state(false);
    let isElectron = $state(false);
    let errorText = $state<string | null>(null);
    let agentModelOptions = $state<ChatModelOption[]>([]);
    let agentModelOptionsLoadError = $state(false);

    // 飞书 / QQ 凭证草稿（仅新输入时加密保存）
    let feishuSecretDraft = $state("");
    let qqSecretDraft = $state("");

    // 配对捕获
    let pairingEnabled = $state(false);
    let pairingProvider = $state<RobotProviderId | null>(null);
    let pairingCaptured = $state(false);
    let pairingSenderId = $state("");
    let pairingSenderName = $state("");
    let pairingChatId = $state("");

    // 白名单草稿
    let whitelistDraft = $state<Record<RobotProviderId, { senderIds: string; chatIds: string }>>({
        wechat: { senderIds: "", chatIds: "" },
        feishu: { senderIds: "", chatIds: "" },
        qq: { senderIds: "", chatIds: "" },
    });

    // 微信登录
    let wechatLogin = $state<{ status: string; qrcodeUrl: string; qrcodeContent: string; verifyCodeHint: boolean }>({
        status: "idle", qrcodeUrl: "", qrcodeContent: "", verifyCodeHint: false,
    });
    let wechatVerifyCodeDraft = $state("");
    let wechatQrDataUrl = $state("");
    let wechatQrError = $state("");
    let wechatLoginInitiated = $state(false);
    let wechatPollTimer: ReturnType<typeof setTimeout> | null = null;
    let destroyFns: Array<() => void> = [];
    let kernelErrorLogged = false;

    const disabled = $derived(!advancedEnabled || loading || saving);

    function detectElectron(): boolean {
        try {
            return typeof (window as unknown as { require?: unknown }).require === "function";
        } catch {
            return false;
        }
    }

    function providerStatusText(provider: RobotProviderId): string {
        const status = providerStatusValue(provider);
        if (provider === "wechat" && status === "waiting_qr" && !wechatLoginInitiated) return translate("robot.unpaired");
        return statusLabel(status);
    }

    function providerStatusValue(provider: RobotProviderId): string {
        const providers = (statusSnapshot?.providers ?? []) as Array<{ provider: RobotProviderId; status: string }>;
        return providers.find((item) => item.provider === provider)?.status ?? "offline";
    }

    function statusLabel(status: string): string {
        const labels: Record<string, string> = {
            ready: translate("robot.ready"), running: translate("ai.automation.running2"), standby: translate("robot.runningOnAnotherDevice"), stopped: translate("ai.tools.stopped"), disabled: translate("notifications.center.disabled"),
            offline: translate("widget.media.offline"), disconnected: translate("widget.media.disconnected"), connecting: translate("robot.connecting"), connected: translate("robot.connected"),
            reconnecting: translate("robot.reconnecting"), waiting_qr: translate("robot.waitingForScan2"), waiting_scan: translate("ai.errors.awaitingConfirmation"),
            waiting_verify_code: translate("robot.waitingForCode"), reauth_required: translate("robot.signInAgain"), error: translate("robot.error"),
        };
        return labels[status] ?? status;
    }

    function statusTone(status: string): "success" | "warning" | "danger" | "neutral" {
        if (["ready", "running", "connected"].includes(status)) return "success";
        if (["standby", "connecting", "reconnecting", "waiting_qr", "waiting_scan", "waiting_verify_code"].includes(status)) return "warning";
        if (["error", "reauth_required"].includes(status)) return "danger";
        return "neutral";
    }

    async function renderWechatQr(content: string): Promise<void> {
        wechatQrDataUrl = "";
        wechatQrError = "";
        const normalized = content.trim();
        if (!normalized) {
            wechatQrError = translate("robot.wechatReturnedNoQrCodeSignInAgain");
            return;
        }
        try {
            wechatQrDataUrl = await QRCode.toDataURL(normalized, {
                width: 256,
                margin: 2,
                errorCorrectionLevel: "M",
                color: { dark: "#142b27", light: "#ffffff" },
            });
        } catch {
            wechatQrError = translate("robot.couldNotGenerateAQrCodeSignInAgain");
        }
    }
    let statusSnapshot = $state<RobotStatusSnapshot | null>(null);
    const wechatConnected = $derived(providerStatusValue("wechat") === "connected" || wechatLogin.status === "confirmed");
    const showWechatLoginPanel = $derived(wechatLoginInitiated && !wechatConnected && wechatLogin.status !== "idle");

    async function refreshStatus(): Promise<void> {
        if (!client) return;
        const snapshot = await client.getStatus();
        if (snapshot) {
            statusSnapshot = snapshot;
            runtimeDevice = snapshot.runtimeDevice ?? null;
            statusText = statusLabel(snapshot.status ?? "unknown");
            modelText = snapshot.model?.configured
                ? `${snapshot.model.providerId ?? snapshot.model.providerType ?? ""} / ${snapshot.model.modelId ?? ""}`
                : translate("robot.modelNotSynced");
        }
    }

    async function refreshPairing(): Promise<void> {
        if (!client) return;
        const result = await client.getPairing();
        const pairing = result?.pairing as { enabled?: boolean; provider?: RobotProviderId; senderId?: string; senderName?: string; chatId?: string } | null;
        if (pairing && pairing.enabled) {
            pairingEnabled = true;
            pairingProvider = pairing.provider ?? null;
            pairingCaptured = Boolean(pairing.senderId);
            pairingSenderId = pairing.senderId ?? "";
            pairingSenderName = pairing.senderName ?? "";
            pairingChatId = pairing.chatId ?? "";
        } else {
            pairingEnabled = false;
            pairingProvider = null;
            pairingCaptured = false;
            pairingSenderId = "";
            pairingSenderName = "";
            pairingChatId = "";
        }
    }

    function syncWhitelistDraft(): void {
        const keys: RobotProviderId[] = ["wechat", "feishu", "qq"];
        for (const key of keys) {
            const admission = settings[key]?.admission;
            if (admission) {
                whitelistDraft[key].senderIds = admission.allowedSenderIds.join("\n");
                whitelistDraft[key].chatIds = admission.allowedChatIds.join("\n");
            }
        }
    }

    async function loadAll(): Promise<void> {
        if (!client) return;
        const loaded = await client.getSettings();
        settings = loaded;
        await refreshAgentModelOptions();
        syncWhitelistDraft();
        await refreshStatus();
        await refreshPairing();
        await refreshWechatLoginState();
        const bootstrap = await client.getBootstrapStatus();
        bootstrapState = bootstrap?.state ?? "idle";
        errorText = null;
    }

    async function refreshAgentModelOptions(): Promise<void> {
        try {
            agentModelOptions = buildChatModelOptions(await getKbSettings());
            agentModelOptionsLoadError = false;
        } catch {
            agentModelOptionsLoadError = true;
        }
    }

    function selectedAgentModelKey(): string {
        if (settings.agentModel !== "explicit" || !settings.agentModelProviderId || !settings.agentModelId) return "";
        return buildChatModelKey(settings.agentModelProviderId, settings.agentModelId);
    }

    async function selectAgentModel(key: string): Promise<void> {
        if (!client || !kernelBridge || saving) return;
        saving = true;
        try {
            if (!key) {
                settings.agentModel = "use_kb_current";
                settings.agentModelProviderId = "";
                settings.agentModelId = "";
            } else {
                const option = agentModelOptions.find((item) => item.key === key);
                if (!option) throw new Error(translate("robot.theSelectedModelIsUnavailableRefreshAndRetry"));
                settings.agentModel = "explicit";
                settings.agentModelProviderId = option.providerId;
                settings.agentModelId = option.modelId;
            }
            settings = await client.saveSettings(settings);
            await syncRobotAgentRuntimeConfig(kernelBridge.client);
            await refreshStatus();
            showMessage(key ? translate("robot.robotAgentModelChanged") : translate("robot.robotAgentNowUsesTheDefaultModel"), 1800);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotChangeTheModel"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function refreshWechatLoginState(): Promise<void> {
        if (!client) return;
        try {
            const state = await client.wechatGetLoginState();
            await applyWechatLoginState(state);
            if (String(state?.status ?? "") === "confirmed") {
                settings = await client.getSettings();
                syncWhitelistDraft();
                await refreshStatus();
            }
        } catch {
            // 未开始登录时忽略
        }
    }

    async function applyWechatLoginState(state: Record<string, unknown> | null | undefined): Promise<void> {
        const previousStatus = wechatLogin.status;
        const wasLoginInitiated = wechatLoginInitiated;
        const status = String(state?.status ?? "");
        const qrcodeContent = typeof state?.qrcodeContent === "string" ? state.qrcodeContent : "";
        if (qrcodeContent) {
            wechatLoginInitiated = true;
            if (qrcodeContent !== wechatLogin.qrcodeContent) await renderWechatQr(qrcodeContent);
        }
        if (status === "confirmed") {
            stopWechatPolling();
            wechatLoginInitiated = false;
            wechatQrDataUrl = "";
            wechatQrError = "";
            if (wasLoginInitiated && previousStatus !== "confirmed") showMessage(translate("robot.wechatConnectedAndListening2"), 2500);
        } else if (status === "expired") {
            stopWechatPolling();
            wechatQrDataUrl = "";
            wechatQrError = translate("robot.theCodeExpiredScanANewOne2");
        }
        wechatLogin = {
            status,
            qrcodeUrl: wechatLogin.qrcodeUrl,
            qrcodeContent: qrcodeContent || wechatLogin.qrcodeContent,
            verifyCodeHint: status === "need_verifycode" || status === "verify_code_blocked",
        };
    }

    function stopWechatPolling(): void {
        if (wechatPollTimer !== null) {
            clearTimeout(wechatPollTimer);
            wechatPollTimer = null;
        }
    }

    function startWechatPolling(): void {
        stopWechatPolling();
        const poll = async () => {
            await refreshWechatLoginState();
            if (wechatPollTimer !== null) wechatPollTimer = setTimeout(() => void poll(), 1000);
        };
        wechatPollTimer = setTimeout(() => void poll(), 0);
    }

    async function connectWechat(): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            const replacingBinding = wechatConnected;
            if (replacingBinding) {
                stopWechatPolling();
                await client.wechatLogout();
                wechatLogin = { status: "idle", qrcodeUrl: "", qrcodeContent: "", verifyCodeHint: false };
                wechatQrDataUrl = "";
                wechatQrError = "";
                await refreshStatus();
            }
            if (!settings.wechat.enabled) {
                settings.wechat.enabled = true;
                await client.saveSettings(settings);
            }
            wechatLoginInitiated = true;
            const result = await client.wechatStartLogin();
            if (result?.ok === false) {
                showMessage(String(result?.message ?? translate("robot.couldNotStartWechatSignIn")), 3000, "error");
                return;
            }
            wechatLogin = {
                status: String(result?.status ?? "wait"),
                qrcodeUrl: typeof result?.qrcodeUrl === "string" ? result.qrcodeUrl : "",
                qrcodeContent: typeof result?.qrcodeContent === "string" ? result.qrcodeContent : "",
                verifyCodeHint: result?.status === "need_verifycode",
            };
            await renderWechatQr(wechatLogin.qrcodeContent || wechatLogin.qrcodeUrl);
            if (wechatLogin.status !== "confirmed") {
                startWechatPolling();
            }
            await refreshStatus();
            if (replacingBinding) showMessage(translate("robot.thePreviousWechatConnectionWasClearedScanTheNewCode"), 2500);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotStartWechatSignIn"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function submitWechatVerifyCode(): Promise<void> {
        if (!client || !wechatVerifyCodeDraft.trim()) return;
        saving = true;
        try {
            const result = await client.wechatSubmitVerifyCode(wechatVerifyCodeDraft.trim());
            if (result?.ok === false) {
                showMessage(String(result?.message ?? translate("robot.couldNotSubmitTheCode")), 3000, "error");
                return;
            }
            wechatVerifyCodeDraft = "";
            await refreshWechatLoginState();
        } finally {
            saving = false;
        }
    }

    async function disconnectWechat(): Promise<void> {
        if (!client) return;
        stopWechatPolling();
        wechatLoginInitiated = false;
        wechatLogin = { status: "idle", qrcodeUrl: "", qrcodeContent: "", verifyCodeHint: false };
        wechatQrDataUrl = "";
        wechatQrError = "";
        try {
            await client.wechatLogout();
        } catch {
            // 忽略
        }
        settings = await client.getSettings();
        syncWhitelistDraft();
        await refreshStatus();
    }

    async function toggleGlobalEnabled(): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            settings.enabled = !settings.enabled;
            if (settings.enabled && !settings.runtimeOwner && runtimeDevice) {
                settings.runtimeOwner = { ...runtimeDevice };
            }
            await client.saveSettings(settings);
            if (settings.enabled) {
                await client.start();
            } else {
                await client.stop();
            }
            await refreshStatus();
            showMessage(settings.enabled ? translate("robot.robotAssistantEnabled") : translate("robot.robotAssistantDisabled"), 2000);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("workspaces.money.couldNotSave"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function selectActiveProvider(value: RobotAssistantSettings["activeProvider"]): Promise<void> {
        if (!client || saving || settings.activeProvider === value) return;
        saving = true;
        try {
            if ((value === "feishu" || value === "qq") && !(await client.validateProviderCredentials(value))) {
                activeSubTab = value;
                showMessage(translate("robot.couldNotReadTheAppIdOrAppSecretRe", { value: (value === "qq" ? "QQ" : translate("notifications.center.feishu")) ?? "" }), 4500, "error");
                return;
            }
            settings.activeProvider = value;
            if (value !== "none") settings[value].enabled = true;
            settings = await client.saveSettings(settings);
            await refreshStatus();
            const label = value === "wechat" ? translate("robot.wechat") : value === "qq" ? "QQ" : value === "feishu" ? translate("notifications.center.feishu") : translate("widget.tasks.none");
            showMessage(value === "none" ? translate("robot.allRobotChannelsStopped") : translate("robot.switchedToTheRobot", { label: (label) ?? "" }), 2000);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotSwitchRobot"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function saveProviderSettings(provider: RobotProviderId): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            const section = settings[provider] as { appId?: string; encryptedAppSecret?: string; admission: RobotAssistantSettings["wechat"]["admission"] } | undefined;
            if (!section) return;
            // 白名单落盘
            const admission = settings[provider].admission;
            admission.allowedSenderIds = whitelistDraft[provider].senderIds
                .split("\n").map((s) => s.trim()).filter(Boolean);
            admission.allowedChatIds = whitelistDraft[provider].chatIds
                .split("\n").map((s) => s.trim()).filter(Boolean);
            // 新输入的 Secret 加密
            const secretDraft = provider === "feishu" ? feishuSecretDraft : provider === "qq" ? qqSecretDraft : "";
            if (provider !== "wechat" && secretDraft.trim()) {
                const encrypted = await client.encryptSecret(secretDraft);
                if (!encrypted) {
                    showMessage(translate("robot.couldNotEncryptTheAppSecret"), 3000, "error");
                    return;
                }
                section.encryptedAppSecret = encrypted;
                if (provider === "feishu") feishuSecretDraft = "";
                else qqSecretDraft = "";
            }
            settings[provider] = { ...section, admission } as never;
            settings = await client.saveSettings(settings);
            if ((provider === "feishu" || provider === "qq") && !(await client.validateProviderCredentials(provider))) {
                showMessage(translate("robot.couldNotReadTheSavedAppSecretEnterItAgain"), 4000, "error");
                return;
            }
            showMessage(provider === "qq" ? translate("robot.qqSettingsSaved") : provider === "feishu" ? translate("robot.feishuSettingsSaved") : translate("mobile.settingsSaved"), 1500);
            await refreshStatus();
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("workspaces.money.couldNotSave"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function startPairing(provider: RobotProviderId): Promise<void> {
        if (!client) return;
        try {
            const result = await client.startPairing(provider);
            if (result?.ok === false) {
                showMessage(String(result?.message ?? translate("robot.couldNotStartPairing")), 3000, "error");
                return;
            }
            await refreshPairing();
            showMessage(translate("robot.listeningForTheNextDirectMessageSendTheRobotA", { value: (provider === "feishu" ? translate("notifications.center.feishu") : provider === "qq" ? "QQ" : translate("robot.wechat")) ?? "" }), 4000);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotStartPairing"), 3000, "error");
        }
    }

    async function approvePairing(): Promise<void> {
        if (!client || !pairingProvider) return;
        try {
            await client.approvePairing(pairingProvider, pairingSenderId || undefined, pairingChatId || undefined);
            await refreshPairing();
            await loadAll();
            showMessage(translate("robot.accountAllowed"), 2000);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotAllowTheAccount"), 3000, "error");
        }
    }

    async function cancelPairing(): Promise<void> {
        if (!client) return;
        try {
            await client.cancelPairing();
            await refreshPairing();
        } catch {
            // 忽略
        }
    }

    async function toggleToolRemoteAllowed(toolName: string): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            const policy = settings.robotToolPolicy.tools[toolName] ?? { remoteAllowed: false };
            policy.remoteAllowed = !policy.remoteAllowed;
            settings.robotToolPolicy.tools[toolName] = policy;
            await client.saveSettings(settings);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("workspaces.money.couldNotSave"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function setDefaultWriteAction(value: "ask" | "deny"): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            settings.robotToolPolicy.defaultWriteAction = value;
            await client.saveSettings(settings);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("workspaces.money.couldNotSave"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    async function setToolWriteAction(toolName: string, value: "ask" | "deny"): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            const policy = settings.robotToolPolicy.tools[toolName] ?? { remoteAllowed: false };
            policy.writeAction = value;
            settings.robotToolPolicy.tools[toolName] = policy;
            await client.saveSettings(settings);
        } finally {
            saving = false;
        }
    }

    async function saveRuntimeLimits(): Promise<void> {
        if (!client || saving) return;
        saving = true;
        try {
            settings.maxMessageLength = Math.max(1, Number(settings.maxMessageLength) || 4000);
            settings.maxReplyChars = Math.max(100, Number(settings.maxReplyChars) || 4000);
            settings.maxConcurrentTurns = Math.max(1, Number(settings.maxConcurrentTurns) || 2);
            settings.modelTimeoutMs = Math.max(1000, Number(settings.modelTimeoutMs) || 50000);
            settings.turnTimeoutMs = Math.max(settings.modelTimeoutMs, Number(settings.turnTimeoutMs) || 180000);
            await client.saveSettings(settings);
            showMessage(translate("robot.runLimitsSaved"), 1500);
        } finally {
            saving = false;
        }
    }

    async function claimCurrentRuntime(): Promise<void> {
        if (!client || !runtimeDevice || saving) return;
        saving = true;
        try {
            settings.runtimeOwner = { ...runtimeDevice };
            settings = await client.saveSettings(settings);
            if (settings.enabled) await client.start();
            await refreshStatus();
            showMessage(translate("robot.thisDeviceNowExclusivelyRunsTheRobot"), 2500);
        } catch (error) {
            showMessage(error instanceof Error ? error.message : translate("robot.couldNotChangeTheHostDevice"), 3000, "error");
        } finally {
            saving = false;
        }
    }

    function handleStatusChanged(): void {
        void refreshStatus();
        void refreshPairing();
    }
    function handlePairingChanged(): void {
        void refreshPairing();
    }
    function handleWechatLoginChanged(payload: unknown): void {
        const state = payload && typeof payload === "object" ? payload as Record<string, unknown> : null;
        void applyWechatLoginState(state).then(async () => {
            if (state?.status === "confirmed") await refreshWechatLoginState();
            else await refreshStatus();
        });
    }
    onMount(() => {
        isElectron = detectElectron();
        kernelBridge = new RobotKernelBridge(plugin);
        kernelStatus = kernelBridge.status;
        client = new RobotSettingsClient(kernelBridge.client);
        destroyFns.push(kernelBridge.subscribe(() => {
            const next = kernelBridge!.status;
            kernelStatus = next;
            if (next === "error" && !kernelErrorLogged) {
                kernelErrorLogged = true;
                console.warn("[RobotKernel] kernel state=error");
            } else if (next === "running") {
                kernelErrorLogged = false;
            }
            // Kernel 进入 running 后无需重开页面，自动刷新设置与状态。
            if (next === "running") {
                loading = true;
                void loadAll().catch((error) => {
                    errorText = error instanceof Error ? error.message : translate("shell.feedback.couldNotLoad");
                }).finally(() => {
                    loading = false;
                });
            }
        }));
        destroyFns.push(client.subscribe("robot.statusChanged", handleStatusChanged));
        destroyFns.push(client.subscribe("robot.providerStatusChanged", handleStatusChanged));
        destroyFns.push(client.subscribe("robot.wechat.loginChanged", handleWechatLoginChanged));
        destroyFns.push(client.subscribe("robot.pairingChanged", handlePairingChanged));
        const handleKbSettingsChanged = () => {
            void refreshAgentModelOptions();
        };
        window.addEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged);
        destroyFns.push(() => window.removeEventListener(KB_SETTINGS_CHANGED_EVENT, handleKbSettingsChanged));
        if (kernelStatus === "running") {
            loading = true;
            void loadAll().catch((error) => {
                errorText = error instanceof Error ? error.message : translate("shell.feedback.couldNotLoad");
            }).finally(() => {
                loading = false;
            });
        } else {
            loading = false;
        }
    });

    onDestroy(() => {
        stopWechatPolling();
        for (const fn of destroyFns.splice(0)) {
            try { fn(); } catch { /* 忽略 */ }
        }
        kernelBridge?.dispose();
        kernelBridge = null;
    });

    const knownTools = [
        "siyuan_kb", "diary_task", "siyuan_database", "siyuan_doc_edit", "siyuan_tree", "siyuan_meta", "siyuan_asset", "siyuan_riff",
        "homepage_components.quick_note", "homepage_components.focus", "homepage_components.accounting",
        "homepage_components.fixed_assets", "homepage_components.anniversary", "homepage_components.favorites",
        "homepage_components.review",
    ];

    function toolLabel(name: string): string {
        const map: Record<string, string> = {
            siyuan_kb: translate("robot.searchTheKnowledgeBase"), diary_task: translate("robot.diaryTasks"), siyuan_database: translate("ai.permission.database"), siyuan_doc_edit: translate("robot.documentEditing"),
            siyuan_tree: translate("robot.documentTree"), siyuan_meta: translate("robot.documentProperties"), siyuan_asset: translate("robot.assets"), siyuan_riff: translate("robot.riffFlashcards"),
            "homepage_components.quick_note": translate("command.quickNotes"), "homepage_components.focus": translate("robot.focusList"),
            "homepage_components.accounting": translate("widget.accounting.title"),
            "homepage_components.fixed_assets": translate("widget.fixedAssets.title"), "homepage_components.anniversary": translate("robot.countdownEvents"),
            "homepage_components.favorites": translate("widget.media.favorites"), "homepage_components.review": translate("robot.reviews"),
        };
        return map[name] ?? name;
    }
</script>

<div class="robot-settings">
    {#if !advancedEnabled}
        <div class="robot-notice">{translate("robot.robotAssistantRequiresMembership")}</div>
    {:else if kernelStatus === "loading"}
        <div class="robot-notice">{translate("robot.startingRobotKernel")}</div>
    {:else if kernelStatus === "error"}
        <div class="robot-notice robot-notice--error">{translate("robot.theRobotKernelFailedToStartCheckTheSiyuanKernel")}</div>
    {:else if kernelStatus === "stopped" || kernelStatus === "unavailable"}
        <div class="robot-notice">{translate("robot.robotKernelIsStopped")}</div>
    {:else if bootstrapState === "initializing"}
        <div class="robot-notice">{translate("robot.startingRobotService")}</div>
    {:else if bootstrapState === "error"}
        <div class="robot-notice robot-notice--error">{translate("robot.theRobotServiceFailedToStart")}</div>
    {:else if loading}
        <div class="robot-notice">{translate("common.loading")}</div>
    {:else if errorText}
        <div class="robot-notice robot-notice--error">{translate("robot.couldNotLoad")}{errorText}</div>
    {:else}
        {#if activeSubTab === "general"}
        <SettingSection title={translate("settings.nav.robotAssistant")}>
            <SettingRow title={translate("robot.enableRobotAssistant")}>
                <div class="robot-switch-control">
                    <span>{settings.enabled ? translate("notifications.center.enabled") : translate("notifications.center.disabled")}</span>
                    <input class="b3-switch fn__flex-center" type="checkbox" checked={settings.enabled}
                        onchange={() => toggleGlobalEnabled()} disabled={disabled} aria-label={translate("robot.enableRobotAssistant")} />
                </div>
            </SettingRow>
            <SettingRow title={translate("robot.activeRobot")} description={translate("robot.oneChannelCanRunAtATimeOtherChannelsKeep")}>
                <select
                    class="b3-select robot-provider-select"
                    value={settings.activeProvider}
                    onchange={(event) => selectActiveProvider((event.currentTarget as HTMLSelectElement).value as RobotAssistantSettings["activeProvider"])}
                    disabled={disabled}
                    aria-label={translate("robot.activeRobot")}
                >
                    <option value="none">{translate("robot.noRobot")}</option>
                    <option value="wechat">{translate("settings.nav.robotAssistant.wechat")}</option>
                    <option value="qq" disabled={!isElectron}>{translate("robot.qqRobotDesktop")}</option>
                    <option value="feishu" disabled={!isElectron}>{translate("robot.feishuRobotDesktop")}</option>
                </select>
            </SettingRow>
            <SettingRow title={translate("robot.robotCoreStatus")}>
                <span class="robot-status-pill robot-status-pill--{statusTone(statusSnapshot?.status ?? 'stopped')}">{statusText}</span>
            </SettingRow>
            <SettingRow title={translate("robot.hostDevice")} description={translate("robot.onlyTheSelectedDeviceConnectsToTheRobotOtherDevices")}>
                <div class="robot-runtime-owner">
                    <span class="robot-status-pill robot-status-pill--{settings.runtimeOwner?.deviceId === runtimeDevice?.deviceId ? 'success' : 'warning'}">
                        {settings.runtimeOwner?.deviceName || settings.runtimeOwner?.deviceId || translate("robot.noDeviceSelected")}
                    </span>
                    <button
                        class="b3-button b3-button--text"
                        disabled={disabled || !runtimeDevice || settings.runtimeOwner?.deviceId === runtimeDevice?.deviceId}
                        onclick={claimCurrentRuntime}
                    >{settings.runtimeOwner?.deviceId === runtimeDevice?.deviceId ? translate("settings.search.banner.scope") : translate("robot.useThisDevice")}</button>
                </div>
            </SettingRow>
            <SettingRow title={translate("robot.currentAgentModel")}>
                <span class="robot-status-pill">{modelText}</span>
            </SettingRow>
        </SettingSection>

        <SettingSection title={translate("robot.runLimits")}>
            <SettingRow title={translate("robot.messageAndReplyLengths")}>
                <input class="b3-text-field fn__size150" type="number" min="1" bind:value={settings.maxMessageLength} disabled={disabled} />
                <input class="b3-text-field fn__size150" type="number" min="100" bind:value={settings.maxReplyChars} disabled={disabled} />
            </SettingRow>
            <SettingRow title={translate("robot.concurrencyAndTimeouts")} description={translate("robot.setAgentConcurrencyModelTimeoutAndRunTimeoutInMilliseconds")}>
                <input class="b3-text-field fn__size100" type="number" min="1" bind:value={settings.maxConcurrentTurns} disabled={disabled} />
                <input class="b3-text-field fn__size150" type="number" min="1000" bind:value={settings.modelTimeoutMs} disabled={disabled} />
                <input class="b3-text-field fn__size150" type="number" min="1000" bind:value={settings.turnTimeoutMs} disabled={disabled} />
                <button class="b3-button b3-button--text" disabled={disabled} onclick={() => saveRuntimeLimits()}>{translate("robot.saveLimits")}</button>
            </SettingRow>
            <SettingRow title={translate("robot.remoteConversationContext")}>
                <span class="robot-status-pill robot-status-pill--success">{translate("robot.alwaysKeep")}</span>
            </SettingRow>
        </SettingSection>

        {:else if activeSubTab === "wechat"}
        <SettingSection title={translate("settings.nav.robotAssistant.wechat")}>
            <div class="robot-provider-card">
                <div class="robot-provider-card__head">
                    <div class="robot-provider-intro">
                        <span class="robot-provider-icon"><SiyuanIcon name="wechatRobot" size={32} title={translate("robot.wechat")} /></span>
                        <p class="robot-provider-desc">{translate("robot.runsInTheKernel")}</p>
                    </div>
                    <span class="robot-status-pill robot-status-pill--{statusTone(providerStatusValue('wechat'))}">{providerStatusText("wechat")}</span>
                </div>

                <SettingRow title={translate("robot.status")}>
                    <span class="robot-status-pill robot-status-pill--{settings.activeProvider === 'wechat' ? 'success' : 'neutral'}">
                        {settings.activeProvider === "wechat" ? translate("widget.media.inUse") : translate("robot.settingsOnly")}
                    </span>
                </SettingRow>
                <SettingRow title={translate("robot.directAndGroupChats")}>
                    <div class="robot-toggle-group">
                        <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.wechat.admission.privateChatAllowed} disabled={disabled} /> {translate("robot.allowDirectChats")}</label>
                        <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.wechat.admission.groupChatAllowed} disabled={disabled} /> {translate("robot.allowGroupChats")}</label>
                        <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.wechat.admission.groupRequireMention} disabled={disabled} /> {translate("robot.requireAMentionInGroupChats")}</label>
                    </div>
                </SettingRow>
                <SettingRow title={translate("robot.allowedUserAndChatIds")} description={translate("robot.accessIsOffByDefaultCaptureAndApproveAnAccount")}>
                    <div class="robot-whitelist">
                        <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.wechat.senderIds}
                            placeholder={translate("robot.userIdsOnePerLine")} disabled={disabled}></textarea>
                        <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.wechat.chatIds}
                            placeholder={translate("robot.chatIdsOnePerLine")} disabled={disabled}></textarea>
                    </div>
                </SettingRow>

                {#if wechatConnected}
                    <div class="robot-wechat-connected">
                        <div class="robot-wechat-connected__icon">✓</div>
                        <div class="robot-wechat-connected__content">
                            <strong>{translate("robot.wechatConnectedAndListening")}</strong>
                            <span>{settings.wechat.displayName || translate("robot.currentWechatRobot")}</span>
                        </div>
                        <span class="robot-live-dot"><i></i> {translate("robot.online")}</span>
                    </div>
                {/if}

                {#if pairingEnabled && pairingProvider === "wechat"}
                    <div class="robot-wechat-pairing robot-wechat-pairing--{pairingCaptured ? 'captured' : 'waiting'}">
                        <div class="robot-wechat-pairing__icon">{pairingCaptured ? "✓" : "…"}</div>
                        <div class="robot-wechat-pairing__content">
                            {#if pairingCaptured}
                                <strong>{translate("robot.capturedWechatAccount")}</strong>
                                <span>{pairingSenderName || pairingSenderId}</span>
                                <small>{translate("robot.userId")}{pairingSenderId}<br />{translate("robot.chatId")}{pairingChatId}</small>
                            {:else}
                                <strong>{translate("robot.waitingForTheNextWechatDirectMessage")}</strong>
                                <span>{translate("robot.sendTheRobotADirectMessage")}</span>
                            {/if}
                        </div>
                        <div class="robot-wechat-pairing__actions">
                            {#if pairingCaptured}
                                <button class="b3-button robot-action robot-action--primary" disabled={disabled}
                                    onclick={() => approvePairing()}>{translate("robot.allowThisAccount")}</button>
                            {/if}
                            <button class="b3-button robot-action robot-action--secondary" disabled={disabled}
                                onclick={() => cancelPairing()}>{translate("robot.cancelCapture")}</button>
                        </div>
                    </div>
                {/if}

                {#if showWechatLoginPanel}
                    <div class="robot-wechat-login">
                        {#if wechatLogin.status !== "expired"}
                            <div class="robot-qr-shell">
                                {#if wechatQrDataUrl}
                                    <img class="robot-qr" src={wechatQrDataUrl} alt={translate("robot.wechatSignInQrCode")} />
                                {:else if wechatQrError}
                                    <div class="robot-qr-placeholder robot-qr-placeholder--error">{wechatQrError}</div>
                                {:else}
                                    <div class="robot-qr-placeholder">{translate("robot.generatingAQrCode")}</div>
                                {/if}
                            </div>
                        {/if}
                        <div class="robot-wechat-login__status">
                            {#if wechatLogin.status === "wait"}{translate("robot.waitingForScan")}
                            {:else if wechatLogin.status === "scaned"}{translate("robot.scannedConfirmOnYourPhone")}
                            {:else if wechatLogin.status === "scaned_but_redirect"}{translate("robot.scannedSwitchingTheSignInServer")}
                            {:else if wechatLogin.status === "expired"}{translate("robot.theCodeExpiredScanANewOne")}
                            {:else if wechatLogin.verifyCodeHint}
                                {translate("robot.enterTheDigitsShownInWechatOnYourPhone")}
                                <input class="b3-text-field fn__size200" bind:value={wechatVerifyCodeDraft}
                                    placeholder={translate("robot.pairingDigits")} disabled={disabled} />
                                <button class="b3-button fn__size150" disabled={disabled}
                                    onclick={() => submitWechatVerifyCode()}>{translate("robot.submit")}</button>
                            {:else}{wechatLogin.status}{/if}
                        </div>
                        {#if wechatLogin.status === "wait" || wechatLogin.status === "scaned"}
                            <div class="robot-wechat-login__hint">{translate("robot.scanTheCodeInWechatAndConfirmOnYourPhone")}</div>
                        {/if}
                    </div>
                {/if}

                <div class="robot-provider-actions">
                    <button class="b3-button robot-action robot-action--primary" disabled={disabled}
                        onclick={() => connectWechat()}>
                        {wechatConnected ? translate("robot.pairWechatAgain") : showWechatLoginPanel ? translate("robot.refreshCode") : translate("robot.pairWechatByQrCode")}
                    </button>
                    <button class="b3-button robot-action robot-action--danger" disabled={disabled || (!wechatConnected && !showWechatLoginPanel)}
                        onclick={() => disconnectWechat()}>{wechatConnected ? translate("widget.time.unlink") : translate("robot.cancelScanning")}</button>
                    <button class="b3-button robot-action robot-action--secondary" disabled={disabled}
                        onclick={() => saveProviderSettings("wechat")}>{translate("workspaces.diary.saveSettings")}</button>
                    <button class="b3-button robot-action robot-action--secondary"
                        disabled={disabled || settings.activeProvider !== "wechat" || !wechatConnected || (pairingEnabled && pairingProvider === "wechat")}
                        onclick={() => startPairing("wechat")}>{pairingEnabled && pairingProvider === "wechat" ? translate("robot.capturing") : translate("robot.captureNextDirectMessage")}</button>
                </div>
            </div>
        </SettingSection>

        {:else if activeSubTab === "feishu"}
        <SettingSection title={translate("settings.nav.robotAssistant.feishu")}>
            <div class="robot-provider-card">
                <div class="robot-provider-card__head">
                    <div class="robot-provider-intro">
                        <span class="robot-provider-icon"><SiyuanIcon name="feishuRobot" size={32} title={translate("notifications.center.feishu")} /></span>
                        <p class="robot-provider-desc">{translate("robot.theOfficialFeishuPersistentConnectionSdkRunsOnSiyuanDesktop")}</p>
                    </div>
                    <span class="robot-status-pill robot-status-pill--{statusTone(providerStatusValue('feishu'))}">{providerStatusText("feishu")}</span>
                </div>
                {#if !isElectron}
                    <div class="robot-notice">{translate("robot.theFeishuRobotRequiresSiyuanDesktop")}</div>
                {:else}
                    <SettingRow title={translate("robot.status")}>
                        <span class="robot-status-pill robot-status-pill--{settings.activeProvider === 'feishu' ? 'success' : 'neutral'}">
                            {settings.activeProvider === "feishu" ? translate("widget.media.inUse") : translate("robot.settingsOnly")}
                        </span>
                    </SettingRow>
                    <SettingRow title="App ID">
                        <input class="b3-text-field fn__size200" bind:value={settings.feishu.appId} disabled={disabled} />
                    </SettingRow>
                    <SettingRow title="App Secret" description={translate("robot.leaveBlankToKeepTheSavedSecret")}>
                        <input class="b3-text-field fn__size200" type="password" bind:value={feishuSecretDraft}
                            placeholder={translate("robot.newAppSecretOptional")} disabled={disabled} />
                    </SettingRow>
                    <SettingRow title={translate("robot.directAndGroupChats")}>
                        <div class="robot-toggle-group">
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.feishu.admission.privateChatAllowed} disabled={disabled} /> {translate("robot.allowDirectChats")}</label>
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.feishu.admission.groupChatAllowed} disabled={disabled} /> {translate("robot.allowGroupChats")}</label>
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.feishu.admission.groupRequireMention} disabled={disabled} /> {translate("robot.requireAMentionInGroupChats")}</label>
                        </div>
                    </SettingRow>
                    <SettingRow title={translate("robot.allowedUserAndGroupIds")} description={translate("robot.onePerLine")}>
                        <div class="robot-whitelist">
                            <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.feishu.senderIds}
                                placeholder={translate("robot.userIdsOnePerLine")} disabled={disabled}></textarea>
                            <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.feishu.chatIds}
                                placeholder={translate("robot.groupIdsOnePerLine")} disabled={disabled}></textarea>
                        </div>
                    </SettingRow>
                    <div class="robot-provider-actions">
                        <button class="b3-button robot-action robot-action--primary" disabled={disabled}
                            onclick={() => saveProviderSettings("feishu")}>{translate("robot.saveFeishuSettings")}</button>
                        <button class="b3-button robot-action robot-action--secondary"
                            onclick={() => startPairing("feishu")} disabled={disabled || settings.activeProvider !== "feishu"}>{translate("robot.captureNextDirectMessage")}</button>
                    </div>
                {/if}
            </div>
        </SettingSection>

        {#if pairingEnabled && pairingProvider === "feishu"}
            <SettingSection title={translate("robot.captureAccount")}>
                {#if pairingCaptured}
                    <SettingRow title={translate("robot.capturedAccount")}>
                        <div class="robot-pairing-captured">
                            <div>{pairingSenderName || pairingSenderId}</div>
                            <div>ID：{pairingSenderId}</div>
                            <div>{translate("robot.chat")}{pairingChatId}</div>
                            <div class="robot-inline-actions">
                                <button class="b3-button b3-button--text" disabled={disabled} onclick={() => approvePairing()}>{translate("robot.allow")}</button>
                                <button class="b3-button b3-button--text" disabled={disabled} onclick={() => cancelPairing()}>{translate("common.cancel")}</button>
                            </div>
                        </div>
                    </SettingRow>
                {:else}
                    <SettingRow title={translate("robot.waitingForTheNextDirectMessage")}>
                        <button class="b3-button b3-button--text" disabled={disabled} onclick={() => cancelPairing()}>{translate("robot.cancelCapture")}</button>
                    </SettingRow>
                {/if}
            </SettingSection>
        {/if}

        {:else if activeSubTab === "qq"}
        <SettingSection title={translate("settings.nav.robotAssistant.qq")}>
            <div class="robot-provider-card">
                <div class="robot-provider-card__head">
                    <div class="robot-provider-intro">
                        <span class="robot-provider-icon"><SiyuanIcon name="qqRobot" size={32} title="QQ" /></span>
                        <p class="robot-provider-desc">{translate("robot.theOfficialQqRobotSdkRunsOnSiyuanDesktop")}</p>
                    </div>
                    <span class="robot-status-pill robot-status-pill--{statusTone(providerStatusValue('qq'))}">{providerStatusText("qq")}</span>
                </div>
                <SettingRow title={translate("robot.developerPlatform")} description={translate("robot.createARobotToGetItsAppIdAndApp")}>
                    <div class="robot-platform-links">
                        <a
                            class="b3-button robot-action robot-action--primary"
                            href="https://q.qq.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                        >{translate("robot.openQqDeveloperPlatform")}</a>
                        <a
                            class="b3-button robot-action robot-action--secondary"
                            href="https://bot.q.qq.com/wiki/"
                            target="_blank"
                            rel="noopener noreferrer"
                        >{translate("robot.integrationGuide")}</a>
                    </div>
                </SettingRow>
                {#if !isElectron}
                    <div class="robot-notice">{translate("robot.theQqRobotRequiresSiyuanDesktop")}</div>
                {:else}
                    <SettingRow title={translate("robot.status")}>
                        <span class="robot-status-pill robot-status-pill--{settings.activeProvider === 'qq' ? 'success' : 'neutral'}">
                            {settings.activeProvider === "qq" ? translate("widget.media.inUse") : translate("robot.settingsOnly")}
                        </span>
                    </SettingRow>
                    <SettingRow title="App ID">
                        <input class="b3-text-field fn__size200" bind:value={settings.qq.appId} disabled={disabled} />
                    </SettingRow>
                    <SettingRow title="App Secret" description={translate("robot.leaveBlankToKeepTheSavedSecret")}>
                        <input class="b3-text-field fn__size200" type="password" bind:value={qqSecretDraft}
                            placeholder={translate("robot.newAppSecretOptional")} disabled={disabled} />
                    </SettingRow>
                    <SettingRow title={translate("robot.directAndGroupChats")}>
                        <div class="robot-toggle-group">
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.qq.admission.privateChatAllowed} disabled={disabled} /> {translate("robot.allowDirectChats")}</label>
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.qq.admission.groupChatAllowed} disabled={disabled} /> {translate("robot.allowGroupChats")}</label>
                            <label class="robot-check-label"><input class="b3-switch" type="checkbox" bind:checked={settings.qq.admission.groupRequireMention} disabled={disabled} /> {translate("robot.requireAMentionInGroupChats")}</label>
                        </div>
                    </SettingRow>
                    <SettingRow title={translate("robot.allowedUserAndGroupIds")} description={translate("robot.onePerLine")}>
                        <div class="robot-whitelist">
                            <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.qq.senderIds}
                                placeholder={translate("robot.userIdsOnePerLine")} disabled={disabled}></textarea>
                            <textarea class="b3-text-field robot-whitelist__area" bind:value={whitelistDraft.qq.chatIds}
                                placeholder={translate("robot.groupIdsOnePerLine")} disabled={disabled}></textarea>
                        </div>
                    </SettingRow>
                    <div class="robot-provider-actions">
                        <button class="b3-button robot-action robot-action--primary" disabled={disabled}
                            onclick={() => saveProviderSettings("qq")}>{translate("robot.saveQqSettings")}</button>
                        <button class="b3-button robot-action robot-action--secondary"
                            onclick={() => startPairing("qq")} disabled={disabled || settings.activeProvider !== "qq"}>{translate("robot.captureNextDirectMessage")}</button>
                    </div>
                {/if}
            </div>
        </SettingSection>

        {#if pairingEnabled && pairingProvider === "qq"}
            <SettingSection title={translate("robot.captureAccount")}>
                {#if pairingCaptured}
                    <SettingRow title={translate("robot.capturedAccount")}>
                        <div class="robot-pairing-captured">
                            <div>{pairingSenderName || pairingSenderId}</div>
                            <div>ID：{pairingSenderId}</div>
                            <div>{translate("robot.chat")}{pairingChatId}</div>
                            <div class="robot-inline-actions">
                                <button class="b3-button b3-button--text" disabled={disabled} onclick={() => approvePairing()}>{translate("robot.allow")}</button>
                                <button class="b3-button b3-button--text" disabled={disabled} onclick={() => cancelPairing()}>{translate("common.cancel")}</button>
                            </div>
                        </div>
                    </SettingRow>
                {:else}
                    <SettingRow title={translate("robot.waitingForTheNextDirectMessage")}>
                        <button class="b3-button b3-button--text" disabled={disabled}
                            onclick={() => cancelPairing()}>{translate("robot.cancelCapture")}</button>
                    </SettingRow>
                {/if}
            </SettingSection>
        {/if}

        {:else if activeSubTab === "agent"}
        <SettingSection title={translate("robot.agentModel")}>
            {#if agentModelOptionsLoadError}
                <div class="robot-notice robot-notice--error agent-model-load-warning">
                    {translate("robot.couldNotLoadKnowledgeBaseSettingsShowingTheLastAvailable")}
                </div>
            {/if}
            <SettingRow title={translate("robot.agentModel2")} description={translate("robot.selectAnEnabledKnowledgeBaseModel")}>
                <select class="b3-select robot-model-select" value={selectedAgentModelKey()}
                    onchange={(event) => selectAgentModel((event.currentTarget as HTMLSelectElement).value)}
                    disabled={disabled || agentModelOptionsLoadError} aria-label={translate("robot.robotAgentModel")}>
                    <option value="">{translate("robot.useTheGlobalDefault")}</option>
                    {#if selectedAgentModelKey() && !agentModelOptions.some((option) => option.key === selectedAgentModelKey())}
                        <option value={selectedAgentModelKey()} disabled>
                            {translate("robot.selectedModelIsUnavailable")}{settings.agentModelProviderId} / {settings.agentModelId}）
                        </option>
                    {/if}
                    {#each agentModelOptions as option (option.key)}
                        <option value={option.key}>{option.label}</option>
                    {/each}
                </select>
            </SettingRow>
            <SettingRow title={translate("robot.activeModel")}>
                <span class="robot-status-pill">{modelText}</span>
            </SettingRow>
        </SettingSection>

        <SettingSection title={translate("robot.aiToolsAvailableToTheRobot")}>
            <SettingRow title={translate("robot.defaultWritePolicy")}>
                <select class="b3-select fn__size150" value={settings.robotToolPolicy.defaultWriteAction}
                    onchange={(e) => setDefaultWriteAction((e.currentTarget as HTMLSelectElement).value as "ask" | "deny")}
                    disabled={disabled}>
                    <option value="ask">{translate("robot.confirmWriteActions")}</option>
                    <option value="deny">{translate("robot.denyWritesByDefault")}</option>
                </select>
            </SettingRow>
            {#each knownTools as toolName}
                {@const entry = settings.robotToolPolicy.tools[toolName] ?? { remoteAllowed: false }}
                <SettingRow title={toolLabel(toolName)}>
                    <label class="robot-check-label">
                        <input class="b3-switch" type="checkbox" checked={entry.remoteAllowed}
                            onchange={() => toggleToolRemoteAllowed(toolName)} disabled={disabled} />
                        {translate("robot.allowRemoteUse")}
                    </label>
                    <select class="b3-select fn__size150" value={entry.writeAction ?? settings.robotToolPolicy.defaultWriteAction}
                        onchange={(e) => setToolWriteAction(toolName, (e.currentTarget as HTMLSelectElement).value as "ask" | "deny")}
                        disabled={disabled || !entry.remoteAllowed}>
                        <option value="ask">{translate("robot.confirmWriteActions")}</option>
                        <option value="deny">{translate("robot.denyWrites")}</option>
                    </select>
                </SettingRow>
            {/each}
        </SettingSection>

        {:else if activeSubTab === "sessions"}
            {#if client}
                <div class="robot-settings-workspace">
                    <RemoteAgentSessionsDialog {client} />
                </div>
            {/if}
        {:else if activeSubTab === "logs"}
            {#if client}
                <div class="robot-settings-workspace">
                    <RobotMessageLogDialog {client} provider="all" />
                </div>
            {/if}
        {/if}

    {/if}
</div>

<style>
    .robot-settings {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
    }

    .robot-settings-workspace {
        height: min(680px, calc(100vh - 230px));
        min-height: 500px;
        overflow: hidden;
        border: 1px solid var(--b3-border-color);
        border-radius: 10px;
        background: var(--b3-theme-background);
    }

    .robot-inline-actions {
        display: flex;
        gap: 8px;
        margin-top: 6px;
    }

    .robot-notice {
        padding: 1rem;
        border-radius: 8px;
        background: var(--b3-theme-surface);
        border: 1px solid var(--b3-border-color);
        color: var(--b3-theme-on-surface);
    }
    .robot-notice--error {
        color: var(--b3-theme-error);
    }

    .robot-switch-control {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.75rem;
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
    }

    .robot-provider-select {
        width: min(220px, 100%);
        min-height: 32px;
        text-align: center;
        text-align-last: center;
    }

    .robot-model-select {
        width: min(360px, 100%);
        min-height: 32px;
        text-align: center;
        text-align-last: center;
    }

    .agent-model-load-warning {
        margin-bottom: 8px;
        padding: 8px 12px;
    }

    .robot-runtime-owner {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 0.5rem;
        min-width: 0;
    }

    .robot-status-pill {
        display: inline-flex;
        align-items: center;
        min-height: 24px;
        padding: 0.1rem 0.7rem;
        box-sizing: border-box;
        border-radius: 999px;
        background: var(--b3-theme-background);
        border: 1px solid var(--b3-border-color);
        font-size: 12px;
        color: var(--b3-theme-on-surface);
        white-space: nowrap;
    }

    .robot-status-pill--success {
        color: var(--b3-theme-primary);
        border-color: var(--b3-theme-primary-light, var(--b3-theme-primary));
    }

    .robot-status-pill--warning {
        color: #c77800;
        border-color: rgba(199, 120, 0, 0.45);
    }

    .robot-status-pill--danger {
        color: var(--b3-theme-error);
        border-color: var(--b3-theme-error);
    }

    .robot-status-pill--neutral {
        color: var(--b3-theme-on-surface-light);
    }

    .robot-provider-card {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .robot-provider-card__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 0.25rem 0 0.85rem;
        border-bottom: 1px solid var(--b3-border-color);
    }

    .robot-provider-intro {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 0;
    }

    .robot-provider-icon {
        display: inline-grid;
        place-items: center;
        flex: 0 0 36px;
        width: 36px;
        height: 36px;
        color: var(--b3-theme-on-surface);
    }

    .robot-provider-icon :global(.siyuan-icon) {
        display: block;
        vertical-align: middle;
    }

    .robot-provider-desc {
        margin: 0;
        font-size: 12px;
        line-height: 1.6;
        color: var(--b3-theme-on-surface-light);
    }

    .robot-provider-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding-top: 1rem;
        border-top: 1px solid var(--b3-border-color);
    }

    .robot-platform-links {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
    }

    .robot-platform-links .robot-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        text-decoration: none;
    }

    .robot-action {
        min-width: 96px;
        height: 32px;
        padding: 0 1rem;
        border-radius: 8px;
        border: 1px solid transparent;
        box-shadow: none;
        transition: transform 120ms ease, box-shadow 120ms ease, opacity 120ms ease;
    }

    .robot-action:not(:disabled):hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
    }

    .robot-action--primary {
        color: var(--b3-theme-on-primary);
        background: var(--b3-theme-primary);
    }

    .robot-action--secondary {
        color: var(--b3-theme-on-surface);
        background: var(--b3-theme-background);
        border-color: var(--b3-border-color);
    }

    .robot-action--danger {
        color: var(--b3-theme-error);
        background: transparent;
        border-color: var(--b3-theme-error);
    }

    .robot-toggle-group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 0.6rem 1rem;
    }

    .robot-whitelist {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        width: 100%;
    }
    .robot-whitelist__area {
        flex: 1 1 200px;
        min-height: 84px;
        resize: vertical;
    }

    .robot-check-label {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        margin: 0;
        padding: 0.25rem 0.4rem;
        border-radius: 6px;
        font-size: 13px;
        color: var(--b3-theme-on-surface);
    }

    .robot-check-label:hover {
        background: var(--b3-list-hover, var(--b3-theme-background));
    }

    .robot-wechat-connected {
        display: flex;
        align-items: center;
        gap: 0.85rem;
        margin: 0.8rem 0 0.25rem;
        padding: 0.95rem 1rem;
        background: rgba(34, 173, 89, 0.08);
        border: 1px solid rgba(34, 173, 89, 0.35);
        border-radius: 10px;
    }

    .robot-wechat-connected__icon,
    .robot-wechat-pairing__icon {
        display: grid;
        place-items: center;
        flex: 0 0 34px;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        color: #fff;
        background: #22ad59;
        font-weight: 700;
    }

    .robot-wechat-connected__content,
    .robot-wechat-pairing__content {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 0.2rem;
        min-width: 0;
    }

    .robot-wechat-connected__content strong,
    .robot-wechat-pairing__content strong {
        font-size: 13px;
        color: var(--b3-theme-on-surface);
    }

    .robot-wechat-connected__content span,
    .robot-wechat-pairing__content span,
    .robot-wechat-pairing__content small {
        font-size: 12px;
        line-height: 1.55;
        color: var(--b3-theme-on-surface-light);
        word-break: break-all;
    }

    .robot-live-dot {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        flex: 0 0 auto;
        font-size: 12px;
        color: #178847;
    }

    .robot-live-dot i {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #22ad59;
        box-shadow: 0 0 0 4px rgba(34, 173, 89, 0.12);
    }

    .robot-wechat-pairing {
        display: flex;
        align-items: center;
        gap: 0.85rem;
        margin: 0.75rem 0 0.25rem;
        padding: 1rem;
        background: var(--b3-theme-background);
        border: 1px solid var(--b3-border-color);
        border-radius: 10px;
    }

    .robot-wechat-pairing--waiting .robot-wechat-pairing__icon {
        background: #d38a19;
        animation: robot-pairing-pulse 1.5s ease-in-out infinite;
    }

    .robot-wechat-pairing__actions {
        display: flex;
        flex: 0 0 auto;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.45rem;
    }

    @keyframes robot-pairing-pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(211, 138, 25, 0.18); }
        50% { box-shadow: 0 0 0 7px rgba(211, 138, 25, 0); }
    }

    .robot-wechat-login {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.7rem;
        width: min(100%, 460px);
        margin: 0.85rem auto 0.25rem;
        padding: 1.25rem;
        box-sizing: border-box;
        text-align: center;
        background: var(--b3-theme-background);
        border: 1px solid var(--b3-border-color);
        border-radius: 12px;
    }

    .robot-qr-shell {
        display: grid;
        place-items: center;
        width: 224px;
        height: 224px;
        padding: 10px;
        box-sizing: border-box;
        overflow: hidden;
        background: #fff;
        border: 1px solid rgba(0, 0, 0, 0.1);
        border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
    }

    .robot-qr {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        background: #fff;
    }

    .robot-qr-placeholder {
        display: grid;
        place-items: center;
        width: 100%;
        height: 100%;
        padding: 1rem;
        box-sizing: border-box;
        font-size: 12px;
        line-height: 1.6;
        color: #65736f;
    }

    .robot-qr-placeholder--error {
        color: var(--b3-theme-error);
    }

    .robot-wechat-login__status {
        font-size: 13px;
        font-weight: 600;
        color: var(--b3-theme-on-surface);
    }

    .robot-wechat-login__hint {
        font-size: 12px;
        color: var(--b3-theme-on-surface-light);
    }

    .robot-pairing-captured {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 13px;
        color: var(--b3-theme-on-surface);
    }

    @media (max-width: 680px) {
        .robot-settings-workspace {
            height: min(720px, calc(100vh - 190px));
            min-height: 520px;
        }

        .robot-provider-card__head {
            align-items: flex-start;
        }

        .robot-toggle-group {
            justify-content: flex-start;
        }

        .robot-platform-links {
            width: 100%;
            justify-content: flex-start;
        }

        .robot-wechat-login {
            padding: 1rem;
        }

        .robot-wechat-connected,
        .robot-wechat-pairing {
            align-items: flex-start;
            flex-wrap: wrap;
        }

        .robot-wechat-pairing__actions {
            width: 100%;
            padding-left: 2.9rem;
            justify-content: flex-start;
        }

        .robot-qr-shell {
            width: 196px;
            height: 196px;
        }

        .robot-provider-actions > .robot-action {
            flex: 1 1 132px;
        }
    }
</style>
