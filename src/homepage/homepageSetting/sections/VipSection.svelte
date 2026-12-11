<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { onDestroy, onMount } from "svelte";
    import { showMessage } from "siyuan";
    import * as advanced from "@/components/tools/advanced";
    import type { LicenseVerifyResult } from "@/components/tools/advanced";
    import PremiumMark from "@/components/utils/shared/PremiumMark.svelte";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    import { redeemMembership, type RedeemResponse } from "@/services/redemptionService";
    import { syncLicenseStatus, type LicenseSyncResponse } from "@/services/licenseStatusService";
    import {
        MembershipServiceError,
        DEFAULT_BASE_URL,
        confirmActivationBestEffort,
        recoverMembershipByIdentity,
        registerExistingSignedLicense,
        isServerMembershipMetadataConsistent,
    } from "@/services/membershipService";
    import pluginManifest from "../../../../plugin.json";
    import CryptoJS from "crypto-js";

    const { t, date: formatDate } = useI18n();

    interface Props {
        plugin: any;
        USER_NAME: string;
        USER_ID: string;
        USER_CODE: string;
        USER_CODE_V2?: string;
        IDENTITY_SOURCE?: string;
        activated: boolean;
        activationResult: any;
        ActivationCode: string;
        onDeactivate: () => Promise<void>;
        onActivate: () => Promise<void>;
        onActivationCodeChange: (value: string) => void;
        onAdvancedReady?: () => void;
        onMembershipActivated: (result: LicenseVerifyResult) => void;
        onMembershipRevoked: () => void;
    }

    let {
        plugin,
        USER_NAME,
        USER_ID,
        activated,
        activationResult,
        onDeactivate,
        onMembershipActivated,
        onMembershipRevoked,
    }: Props = $props();

    const TUTORIAL_URL = "https://glaube-ty.top/tutorials/siyuan-homepage/";
    const COMMUNITY_GROUP_URL = "https://qm.qq.com/q/uVcJ5zLyGQ";
    const COMMUNITY_GROUP_NUMBER = "1080145391";
    const MEMBER_GROUP_URL = "https://qm.qq.com/q/4ebO3QB6R2";
    const MEMBER_GROUP_NUMBER = "391403097";
    const AFDIAN_PRODUCT_URL =
        "https://www.ifdian.net/a/glaube-ty?utm_source=copylink&utm_medium=link";
    const AFDIAN_STORE_QR_URL =
        "https://glaube-ty.top/uploads/attachments/halo/7f2f48dd-2525-4ec9-b070-8b5fed2494e6.webp";
    const membershipBenefits = [
        { name: t("membership.coreFeatures"), free: true, vip: true },
        { name: t("mobile.mobileHomepage2"), free: false, vip: true },
        { name: t("membership.homepageDock"), free: false, vip: true },
        { name: t("membership.aiKnowledgeBaseFeatures"), free: false, vip: true },
        { name: t("settings.nav.notifyBridge"), free: false, vip: true },
        { name: t("settings.nav.robotAssistant"), free: false, vip: true },
        { name: t("settings.nav.styles"), free: false, vip: true },
        { name: t("membership.additionalWidgets"), free: false, vip: true },
        { name: t("membership.globalClippingWithQuicker"), free: false, vip: true },
        { name: t("membership.futureFeatures"), free: false, vip: true, future: true },
    ];
    // 会员服务器是唯一正式云端地址，禁止由本地配置或页面输入覆盖。
    const serviceBaseUrl = DEFAULT_BASE_URL;
    const ACCOUNT_CHANGED_NO_MUTATION =
        t("membership.theSignedInAccountChangedReturnToTheOriginal");
    const ACCOUNT_CHANGED_AFTER_SAVE =
        t("membership.membershipWasSavedForTheOriginalAccountSwitchBack");

    // ── 兑换状态 ──
    let redemptionCode = $state("");
    let redeeming = $state(false);
    let redeemError = $state("");
    let redeemSuccessMessage = $state("");

    // ── 刷新会员状态 ──
    let syncing = $state(false);
    let syncMessage = $state("");

    // ── 实时身份快照（仅用于界面显示和按钮判断，远程请求仍需重新读取） ──
    let liveUserName = $state("");
    let liveUserId = $state("");
    let liveIdentityLoaded = $state(false);
    // 仅用于异步结果失效，不应成为 effect 的响应式依赖。
    let identityRefreshSeq = 0;

    let registeringExisting = $state(false);
    let autoRegistrationPreparing = $state(false);
    const autoRegistrationAttemptedKeys = new Set<string>();
    const autoRegistrationProbeCompletedKeys = new Set<string>();

    // ── 注销 ──
    let deactivating = $state(false);

    let showRenewal = $state(false);

    // ── 前台忙碌：后台自动登记不应阻塞前台按钮，但前台操作应阻塞后台登记 ──
    const foregroundBusy = $derived(
        redeeming ||
            syncing ||
            deactivating,
    );

    // busy 仅反映前台状态，后台自动登记不阻塞用户交互
    const busy = $derived(foregroundBusy);

    // ── 异步上下文保护 ──
    let componentAlive = $state(true);
    let operationGeneration = $state(0);

    interface OperationContext {
        gen: number;
        userId?: string;
        serviceOrigin: string;
        localSh: string;
    }

    onDestroy(() => {
        componentAlive = false;
        operationGeneration += 1;
        identityRefreshSeq += 1;
    });

    /** 前台操作开始时调用：递增 generation，使旧前台和旧后台请求失效。 */
    function beginForegroundOperation(localSh: string = ""): OperationContext {
        operationGeneration += 1;
        return {
            gen: operationGeneration,
            serviceOrigin: serviceBaseUrl,
            localSh,
        };
    }

    /** 取得实时身份后，把真实 userId 绑定到同一 generation 的上下文。 */
    function bindIdentityContext(ctx: OperationContext, userId: string): OperationContext {
        return {
            gen: ctx.gen,
            userId,
            serviceOrigin: ctx.serviceOrigin,
            localSh: ctx.localSh,
        };
    }

    /** 后台自动登记使用只读快照，不递增 generation；新前台操作开始后自然失效。 */
    function makeBackgroundContext(userId: string, localSh: string): OperationContext {
        return {
            gen: operationGeneration,
            userId,
            serviceOrigin: serviceBaseUrl,
            localSh,
        };
    }

    /** 在同一前台操作内派生子上下文（如登记 SH 后继续 sync），不递增 generation。 */
    function deriveOperationContext(parentCtx: OperationContext, localSh: string): OperationContext {
        return {
            gen: parentCtx.gen,
            userId: parentCtx.userId,
            serviceOrigin: parentCtx.serviceOrigin,
            localSh,
        };
    }

    function isForegroundContextValid(ctx: OperationContext): boolean {
        if (!componentAlive) return false;
        if (ctx.gen !== operationGeneration) return false;
        if (ctx.serviceOrigin !== serviceBaseUrl) return false;
        return true;
    }

    /** 对需要绑定 SH 的操作，再次读取真实本地 ActivationCode 确认未变化。 */
    async function isSavedShContextStillValid(
        ctx: OperationContext,
        expectedSh?: string,
    ): Promise<boolean> {
        if (!isForegroundContextValid(ctx)) return false;
        if (!ctx.localSh) return false;
        if (expectedSh && ctx.localSh !== expectedSh) return false;
        const saved = await advanced.readSavedActivationCodeState(plugin);
        return saved.status === "found" && saved.code === ctx.localSh;
    }

    type LiveIdentityContextResult =
        | { valid: true; reason: "ok"; identity: Awaited<ReturnType<typeof advanced.updateVIP>> }
        | { valid: false; reason: "changed" | "read_error" | "context_invalid" };

    /** 实时身份复核：保留失效原因，避免把账号切换误报为网络或重试操作。 */
    async function checkLiveIdentityContext(
        ctx: OperationContext,
    ): Promise<LiveIdentityContextResult> {
        if (!isForegroundContextValid(ctx) || !ctx.userId) {
            return { valid: false, reason: "context_invalid" };
        }
        try {
            const currentIdentity = await advanced.updateVIP();
            return currentIdentity.USER_ID === ctx.userId
                ? { valid: true, reason: "ok", identity: currentIdentity }
                : { valid: false, reason: "changed" };
        } catch {
            return { valid: false, reason: "read_error" };
        }
    }

    async function requireLiveIdentityContext(
        ctx: OperationContext,
        setFailureMessage: (message: string) => void,
        changedMessage: string,
    ): Promise<boolean> {
        const check = await checkLiveIdentityContext(ctx);
        if (check.valid) return true;
        if (check.reason === "read_error") {
            setFailureMessage(t("membership.couldNotVerifyTheCurrentSiyuanAccountNoLocal"));
        } else if (check.reason === "changed") {
            setFailureMessage(changedMessage);
        }
        return false;
    }

    function invalidateOldOperations(): void {
        operationGeneration += 1;
    }

    // ── 实时身份快照 ──
    function applyLiveIdentitySnapshot(
        identity: { USER_NAME: string; USER_ID: string },
        isInitialLoad = false,
    ): void {
        if (!componentAlive) return;

        const prevUserId = liveUserId;
        liveUserName = identity.USER_NAME;
        liveUserId = identity.USER_ID;

        if (isInitialLoad) {
            liveIdentityLoaded = true;
            return;
        }

        // 真实账号发生变化（含退出登录变为空）时清理旧账号状态
        if (liveUserId !== prevUserId) {
            redeemSuccessMessage = "";
            syncMessage = "";
            invalidateOldOperations();
            autoRegistrationAttemptedKeys.clear();
            autoRegistrationProbeCompletedKeys.clear();
        }
    }

    async function refreshLiveIdentitySnapshot(seq: number): Promise<void> {
        let identity: { USER_NAME: string; USER_ID: string };
        try {
            identity = await advanced.updateVIP();
        } catch {
            return;
        }
        if (!componentAlive) return;
        if (seq !== identityRefreshSeq) return;
        applyLiveIdentitySnapshot(identity);
    }

    onMount(async () => {
        // 初始化时先用 Props 作为临时展示回退
        liveUserName = USER_NAME;
        liveUserId = USER_ID;
        try {
            const identity = await advanced.updateVIP();
            if (!componentAlive) return;
            applyLiveIdentitySnapshot(identity, true);
        } catch {
            // 身份读取失败时保持 Props 作为临时展示回退
            if (componentAlive) {
                liveIdentityLoaded = true;
            }
        }
    });

    $effect(() => {
        // Props 变化只作为“思源身份可能变化”的信号，最终仍以 updateVIP() 真实结果为准
        if (!componentAlive || !liveIdentityLoaded) return;
        void USER_ID;
        void USER_NAME;
        const seq = ++identityRefreshSeq;
        void refreshLiveIdentitySnapshot(seq);
    });

    function clearMessages(ctx?: OperationContext): void {
        if (!ctx || isForegroundContextValid(ctx)) {
            redeemError = "";
            redeemSuccessMessage = "";
            syncMessage = "";
        }
    }

    function setRedeemError(ctx: OperationContext, message: string): void {
        if (isForegroundContextValid(ctx)) redeemError = message;
    }

    function setRedeemSuccess(ctx: OperationContext, message: string): void {
        if (isForegroundContextValid(ctx)) redeemSuccessMessage = message;
    }

    function setSyncMessage(ctx: OperationContext, message: string): void {
        if (isForegroundContextValid(ctx)) syncMessage = message;
    }

    async function activateIfValid(ctx: OperationContext, result: LicenseVerifyResult): Promise<void> {
        if (!isForegroundContextValid(ctx) || !result.valid) return;
        try {
            await onMembershipActivated(result);
        } catch {
            if (isForegroundContextValid(ctx)) {
                showMessage(t("settings.licenseSavedReopenSettingsToRefreshIts"), 3000);
            }
        }
    }

    function isServerMetadataConsistent(
        result: LicenseVerifyResult,
        server: { durationDays: number; issuedDate: string; isLifetime?: boolean },
    ): boolean {
        const info = result.userInfo;
        return Boolean(
            info &&
                typeof info.durationDays === "number" &&
                typeof info.issuedDate === "string" &&
                typeof info.isLifetime === "boolean" &&
                isServerMembershipMetadataConsistent(
                    {
                        durationDays: info.durationDays,
                        issuedDate: info.issuedDate,
                        isLifetime: info.isLifetime,
                    },
                    server,
                ),
        );
    }

    async function revokeIfValid(ctx: OperationContext): Promise<void> {
        if (!isForegroundContextValid(ctx)) return;
        try {
            await onMembershipRevoked();
        } catch {
            if (isForegroundContextValid(ctx)) {
                showMessage(t("settings.licenseClearedReopenSettingsToRefreshIts"), 3000);
            }
        }
    }

    // ── 兑换前刷新身份 ──
    async function refreshIdentityBeforeRedeem(): Promise<{
        userName: string;
        userId: string;
        userCodeV2: string;
    } | null> {
        const identity = await advanced.updateVIP();
        if (!identity.USER_ID) {
            return null;
        }
        return {
            userName: identity.USER_NAME,
            userId: identity.USER_ID,
            userCodeV2: identity.USER_CODE_V2,
        };
    }

    // ── 兑换并激活 ──
    async function handleRedeem(): Promise<void> {
        if (busy) return;

        const code = redemptionCode.trim();
        if (!code) return;

        const ctx = beginForegroundOperation();
        clearMessages(ctx);
        redeeming = true;

        try {
            let freshIdentity: Awaited<ReturnType<typeof refreshIdentityBeforeRedeem>>;
            try {
                freshIdentity = await refreshIdentityBeforeRedeem();
            } catch {
                setRedeemError(
                    ctx,
                    t("membership.couldNotVerifyTheCurrentSiyuanAccountNoLocal2"),
                );
                return;
            }
            if (!isForegroundContextValid(ctx) || !freshIdentity) {
                if (isForegroundContextValid(ctx)) redeemError = t("membership.signInBeforeRedeeming");
                return;
            }

            // 绑定实时身份到同一 generation
            const boundCtx = bindIdentityContext(ctx, freshIdentity.userId);

            const response: RedeemResponse = await redeemMembership({
                userCode: freshIdentity.userCodeV2,
                redemptionCode: code,
                pluginVersion: pluginManifest.version || "unknown",
            });

            if (!isForegroundContextValid(boundCtx)) return;

            if (!(await requireLiveIdentityContext(
                boundCtx,
                (message) => setRedeemError(boundCtx, message),
                t("membership.redemptionWasSubmittedForTheOriginalAccountSwitchBack"),
            ))) {
                return;
            }

            const redemptionCodeHash = await sha256Hex(code);
            const result = await advanced.activateLicense(
                plugin,
                response.license,
                freshIdentity.userName,
                freshIdentity.userId,
                {
                    serverManagedSource: "redemption",
                    serverManagedServiceOrigin: serviceBaseUrl,
                    redemptionCodeHash,
                    redemptionCodeHint: makeRedemptionCodeHint(code),
                },
            );

            if (!isForegroundContextValid(boundCtx)) return;

            if (!result.valid || !result.userInfo) {
                setRedeemError(
                    boundCtx,
                    result.code === 51
                        ? t("membership.theServerRedeemedTheCodeButLocalSavingFailed")
                        : result.error || t("membership.activationFailed"),
                );
                return;
            }

            // SH 已保存后，先确认实时账号，再用签名结果更新界面。
            if (!(await requireLiveIdentityContext(
                boundCtx,
                (message) => setRedeemError(boundCtx, message),
                t("membership.membershipWasSavedForTheOriginalAccountSwitchBack"),
            ))) {
                return;
            }

            // 服务器字段只作协议展示；不一致时保留已验签且已原子记录来源的 SH。
            if (!isServerMetadataConsistent(result, response)) {
                await activateIfValid(boundCtx, result);
                setRedeemSuccess(
                    boundCtx,
                    t("membership.theLicenseWasSavedTheServerDisplayDetailsDo"),
                );
                return;
            }

            await activateIfValid(boundCtx, result);
            if (isForegroundContextValid(boundCtx)) {
                redemptionCode = "";
                showRenewal = false;
            }

            let successMessage = "";
            if (response.reused) {
                successMessage = t("membership.membershipRecoveredForThisAccount");
            } else if (result.userInfo.isLifetime) {
                successMessage = t("membership.lifetimeMembershipActivated");
            } else if (response.isRenewal && response.addedDays) {
                successMessage = t("membership.membershipRenewedForMoreDays", { value: String(response.addedDays) });
            } else if (response.addedDays) {
                successMessage = t("membership.membershipActivatedForDays", { value: String(response.addedDays) });
            } else {
                successMessage = t("membership.membershipActivated");
            }

            setRedeemSuccess(boundCtx, successMessage);

            if (!isForegroundContextValid(boundCtx)) return;

            // 本地保存成功后尽力确认，失败不影响本地激活
            await confirmActivationBestEffort({
                license: response.license,
                userId: freshIdentity.userId,
                pluginVersion: pluginManifest.version || "unknown",
            });

            // 确认请求期间账号可能切换，只接受结束后的新实时身份结果。
            if (isForegroundContextValid(boundCtx)) {
                const seq = ++identityRefreshSeq;
                void refreshLiveIdentitySnapshot(seq);
            }
        } catch (error) {
            if (isForegroundContextValid(ctx)) {
                if (error instanceof MembershipServiceError) {
                    redeemError = error.message;
                } else {
                    redeemError = t("membership.couldNotReachTheActivationServerTryAgainLater");
                }
            }
        } finally {
            redeeming = false;
        }
    }

    interface RegisterSignedLicenseResult {
        attempted: boolean;
        registered: boolean;
        alreadyRegistered: boolean;
        markerSaved: boolean;
        warning?: string;
    }

    async function registerCurrentSignedLicense(
        identity: Awaited<ReturnType<typeof advanced.updateVIP>>,
        localCode: string,
        ctx: OperationContext,
        onRequestStart?: () => void,
    ): Promise<RegisterSignedLicenseResult> {
        const result: RegisterSignedLicenseResult = {
            attempted: false,
            registered: false,
            alreadyRegistered: false,
            markerSaved: false,
        };

        if (!(await isSavedShContextStillValid(ctx, localCode))) return result;
        if (!localCode.startsWith("SH.")) return result;

        const localVerification = await advanced.verifySavedSignedLicenseReadOnly(
            plugin,
            identity.USER_NAME,
            identity.USER_ID,
        );
        if (!(await isSavedShContextStillValid(ctx, localCode))) return result;
        if (!localVerification.valid || localVerification.licenseVersion !== 2) {
            return result;
        }

        const managementState = await advanced.getSavedLicenseManagementState(
            plugin,
            localCode,
            ctx.serviceOrigin,
        );
        if (!(await isSavedShContextStillValid(ctx, localCode))) return result;
        if (!managementState.matchesExpectedLicense || managementState.serverManaged) return result;

        // 所有前置检查通过，即将发送网络请求
        result.attempted = true;
        onRequestStart?.();

        try {
            const response = await registerExistingSignedLicense({
                userCode: identity.USER_CODE_V2,
                currentLicense: localCode,
                pluginVersion: pluginManifest.version || "unknown",
            });

            if (!(await checkLiveIdentityContext(ctx)).valid) return result;
            if (!(await isSavedShContextStillValid(ctx, localCode))) return result;

            result.registered = response.registered;
            result.alreadyRegistered = response.alreadyRegistered;

            if (!isServerMetadataConsistent(localVerification, response)) {
                throw new MembershipServiceError({
                    code: "SERVER_PROTOCOL_ERROR",
                    message: t("membership.invalidServerMembershipStatusYourLocalMembershipWasKept"),
                });
            }

            const markerSaved = await advanced.markCurrentLicenseServerManaged(
                plugin,
                localCode,
                "existing_signed_sh",
                ctx.serviceOrigin,
            );

            if (!(await checkLiveIdentityContext(ctx)).valid) return result;

            result.markerSaved = markerSaved;

            if (!markerSaved) {
                result.warning = t("membership.yourMembershipWorksServerRegistrationWillBeCheckedOn");
            }

            return result;
        } catch (error) {
            // 登记异常由调用方决定如何展示；后台自动登记保持静默。
            throw error;
        }
    }

    async function sha256Hex(input: string): Promise<string> {
        return CryptoJS.SHA256(input).toString(CryptoJS.enc.Hex);
    }

    function makeRedemptionCodeHint(code: string): string {
        const suffix = code.slice(-5);
        return suffix ? `••••${suffix}` : "";
    }

    function makeAutoRegistrationAttemptKey(
        userId: string,
        serviceOrigin: string,
        licenseHash: string,
    ): string {
        return `${userId}|${serviceOrigin}|${licenseHash}`;
    }

    async function autoRegisterExistingSignedLicense(): Promise<void> {
        if (!componentAlive || foregroundBusy || autoRegistrationPreparing || registeringExisting) return;

        // 从函数入口即占用准备锁，覆盖读取本地 SH、实时身份、验签、管理状态、计算哈希和实际请求
        autoRegistrationPreparing = true;
        try {
            const saved = await advanced.readSavedActivationCodeState(plugin);
            // 文件读取失败和授权暂缺都可能是临时状态，不能消耗探测机会。
            if (saved.status !== "found") return;
            const localCode = saved.code;

            let identity: Awaited<ReturnType<typeof advanced.updateVIP>>;
            try {
                identity = await advanced.updateVIP();
            } catch {
                return;
            }
            if (!identity.USER_ID) return;

            const ctx = makeBackgroundContext(identity.USER_ID, localCode);
            const licenseHash = await sha256Hex(localCode);
            const probeKey = makeAutoRegistrationAttemptKey(
                identity.USER_ID,
                ctx.serviceOrigin,
                licenseHash,
            );
            if (autoRegistrationProbeCompletedKeys.has(probeKey)) return;

            if (!localCode.startsWith("SH.")) {
                autoRegistrationProbeCompletedKeys.add(probeKey);
                return;
            }

            // 本地验签：只有真正有效的 SH 才尝试登记
            const localVerification = await advanced.verifySavedSignedLicenseReadOnly(
                plugin,
                identity.USER_NAME,
                identity.USER_ID,
            );
            if (!localVerification.valid || localVerification.licenseVersion !== 2) {
                autoRegistrationProbeCompletedKeys.add(probeKey);
                return;
            }

            // 已被当前服务器管理则无需重复登记
            const managementState = await advanced.getSavedLicenseManagementState(
                plugin,
                localCode,
                ctx.serviceOrigin,
            );
            if (!managementState.matchesExpectedLicense) return;
            if (managementState.serverManaged) {
                autoRegistrationProbeCompletedKeys.add(probeKey);
                return;
            }

            // 同一账号、服务器和 SH 在一次页面生命周期内最多自动请求一次
            if (autoRegistrationAttemptedKeys.has(probeKey)) {
                autoRegistrationProbeCompletedKeys.add(probeKey);
                return;
            }

            if (!isForegroundContextValid(ctx)) return;

            // 任何前台操作开始以后，后台上下文应自然失效
            if (foregroundBusy) return;

            registeringExisting = true;
            let registrationResult: RegisterSignedLicenseResult | undefined;
            try {
                // attemptKey 由 registerCurrentSignedLicense 在真正发送网络请求前加入
                registrationResult = await registerCurrentSignedLicense(identity, localCode, ctx, () => {
                    autoRegistrationAttemptedKeys.add(probeKey);
                });
            } catch {
                // 自动登记仅尽力执行；失败不影响本地会员，也不显示阻断提示。
            } finally {
                registeringExisting = false;
                // 仅在请求实际发出后完成探测；前置条件临时失效时保留后续响应式检查机会。
                if (registrationResult?.attempted || autoRegistrationAttemptedKeys.has(probeKey)) {
                    autoRegistrationProbeCompletedKeys.add(probeKey);
                }
            }
        } finally {
            autoRegistrationPreparing = false;
        }
    }

    $effect(() => {
        // 只读取业务触发条件；准备锁和请求锁仅在异步函数内部互斥使用。
        if (
            foregroundBusy ||
            !activated ||
            activationResult?.licenseVersion !== 2 ||
            !liveUserId
        ) {
            return;
        }

        const serviceOrigin = serviceBaseUrl;
        const identitySignal = liveUserId;
        queueMicrotask(() => {
            if (componentAlive && serviceBaseUrl === serviceOrigin && liveUserId === identitySignal) {
                void autoRegisterExistingSignedLicense();
            }
        });
    });

    // ── 恢复已有会员（不读取本地授权，直接按当前思源账号身份恢复） ──
    async function handleRecoverExistingMembership(): Promise<void> {
        if (busy) return;

        const ctx = beginForegroundOperation();
        clearMessages(ctx);
        syncing = true;

        try {
            let identity: Awaited<ReturnType<typeof advanced.updateVIP>>;
            try {
                identity = await advanced.updateVIP();
            } catch {
                setSyncMessage(
                    ctx,
                    t("membership.couldNotVerifyTheCurrentSiyuanAccountNoLocal2"),
                );
                return;
            }
            if (!isForegroundContextValid(ctx) || !identity.USER_ID) {
                if (isForegroundContextValid(ctx)) syncMessage = t("membership.signInToSiyuanFirst2");
                return;
            }

            const boundCtx = bindIdentityContext(ctx, identity.USER_ID);

            const recovery = await recoverMembershipByIdentity({
                userCode: identity.USER_CODE_V2,
                pluginVersion: pluginManifest.version || "unknown",
            });

            if (!isForegroundContextValid(boundCtx)) return;

            if (!(await requireLiveIdentityContext(
                boundCtx,
                (message) => setSyncMessage(boundCtx, message),
                ACCOUNT_CHANGED_NO_MUTATION,
            ))) {
                return;
            }

            const result = await advanced.activateLicense(
                plugin,
                recovery.license,
                identity.USER_NAME,
                identity.USER_ID,
                {
                    serverManagedSource: "identity_recovery",
                    serverManagedServiceOrigin: serviceBaseUrl,
                },
            );

            if (!isForegroundContextValid(boundCtx)) return;

            if (!result.valid || !result.userInfo) {
                setSyncMessage(
                    boundCtx,
                    result.code === 51
                        ? t("membership.theServerVerifiedMembershipButLocalSavingFailedCheck")
                        : result.error || t("membership.theRecoveredActivationCodeFailedVerification2"),
                );
                return;
            }

            if (!(await requireLiveIdentityContext(
                boundCtx,
                (message) => setSyncMessage(boundCtx, message),
                ACCOUNT_CHANGED_AFTER_SAVE,
            ))) {
                return;
            }

            if (!isServerMetadataConsistent(result, recovery)) {
                await activateIfValid(boundCtx, result);
                setSyncMessage(
                    boundCtx,
                    t("membership.theVerifiedLicenseWasSavedButServerDetailsDid"),
                );
                return;
            }

            await activateIfValid(boundCtx, result);
            let successMessage = t("membership.membershipRecoveredFromTheServerForTheCurrentSiyuan");
            setSyncMessage(boundCtx, successMessage);

            if (!isForegroundContextValid(boundCtx)) return;

            await confirmActivationBestEffort({
                license: recovery.license,
                userId: identity.USER_ID,
                pluginVersion: pluginManifest.version || "unknown",
            });
        } catch (error) {
            if (isForegroundContextValid(ctx)) {
                if (error instanceof MembershipServiceError) {
                    syncMessage = error.message;
                } else {
                    syncMessage = t("membership.couldNotReachTheActivationServerYourLocalMembership");
                }
            }
        } finally {
            syncing = false;
            if (componentAlive && ctx.gen === operationGeneration) {
                const seq = ++identityRefreshSeq;
                void refreshLiveIdentitySnapshot(seq);
            }
        }
    }

    // ── 刷新当前会员状态（仅手动触发，需要本地 SH） ──
    async function handleRefreshMembershipStatus(): Promise<void> {
        if (busy) return;

        const ctx = beginForegroundOperation();
        clearMessages(ctx);
        syncing = true;
        let identity: Awaited<ReturnType<typeof advanced.updateVIP>> | null = null;

        try {
            try {
                identity = await advanced.updateVIP();
            } catch {
                setSyncMessage(
                    ctx,
                    t("membership.couldNotVerifyTheCurrentSiyuanAccountNoLocal2"),
                );
                return;
            }
            if (!isForegroundContextValid(ctx) || !identity.USER_ID) {
                if (isForegroundContextValid(ctx)) syncMessage = t("membership.signInToSiyuanFirst2");
                return;
            }

            const boundCtx = bindIdentityContext(ctx, identity.USER_ID);

            const savedActivation = await advanced.readSavedActivationCodeState(plugin);
            if (savedActivation.status === "error") {
                setSyncMessage(
                    boundCtx,
                    t("membership.couldNotReadTheLocalLicenseCheckTheSiyuan"),
                );
                return;
            }
            const localCode = savedActivation.status === "found" ? savedActivation.code : "";

            if (!localCode) {
                setSyncMessage(
                    boundCtx,
                    t("membership.localLicenseNotFoundSelectRecoverMembershipToRestore"),
                );
                return;
            }

            if (!localCode.startsWith("SH.")) {
                setSyncMessage(
                    boundCtx,
                    t("membership.theLocalLicenseIsNotAnShActivationCode2"),
                );
                return;
            }

            const ctxWithSh = deriveOperationContext(boundCtx, localCode);
            let registrationWarning = "";
            try {
                const registrationResult = await registerCurrentSignedLicense(
                    identity,
                    localCode,
                    ctxWithSh,
                );
                if (registrationResult.warning) {
                    registrationWarning = registrationResult.warning;
                }
            } catch (error) {
                if (
                    error instanceof MembershipServiceError &&
                    (error.code === "SERVER_MEMBERSHIP_ALREADY_EXISTS" ||
                        error.code === "LICENSE_NOT_ACTIVE" ||
                        error.code === "LICENSE_EXPIRED" ||
                        error.code === "MEMBERSHIP_REVOKED")
                ) {
                    // 服务器已有其他当前授权、本地 SH 已非活动、自然过期或账号已被标记 revoked 时，
                    // 继续由正式 /api/licenses/sync 给出最终状态，登记阶段不删除本地 SH。
                } else {
                    if (isForegroundContextValid(boundCtx)) {
                        syncMessage =
                            error instanceof MembershipServiceError &&
                            (error.code === "NETWORK_ERROR" || error.code === "TIMEOUT")
                                ? t("membership.couldNotReachTheActivationServerYourLocalMembership")
                                : error instanceof MembershipServiceError
                                    ? error.message
                                    : t("membership.couldNotReachTheActivationServerYourLocalMembership");
                    }
                    return;
                }
            }

            if (!isForegroundContextValid(boundCtx)) return;
            if (!(await isSavedShContextStillValid(ctxWithSh, localCode))) return;

            const response: LicenseSyncResponse = await syncLicenseStatus({
                userCode: identity.USER_CODE_V2,
                currentLicense: localCode,
                pluginVersion: pluginManifest.version || "unknown",
            });

            if (!isForegroundContextValid(boundCtx)) return;

            if (response.status === "active") {
                if (!(await requireLiveIdentityContext(
                    boundCtx,
                    (message) => setSyncMessage(boundCtx, message),
                    ACCOUNT_CHANGED_NO_MUTATION,
                ))) {
                    return;
                }

                let result: LicenseVerifyResult;

                if (response.changed) {
                    result = await advanced.activateLicense(
                        plugin,
                        response.license,
                        identity.USER_NAME,
                        identity.USER_ID,
                        {
                            serverManagedSource: "license_sync",
                            serverManagedServiceOrigin: serviceBaseUrl,
                        },
                    );
                } else {
                    result = await advanced.verifySavedSignedLicenseReadOnly(
                        plugin,
                        identity.USER_NAME,
                        identity.USER_ID,
                    );
                }

                if (!isForegroundContextValid(boundCtx)) return;

                if (!result.valid || !result.userInfo) {
                    setSyncMessage(
                        boundCtx,
                        result.code === 51
                            ? t("membership.serverStatusSyncedButLocalSavingFailedCheckWrite")
                            : result.error || t("membership.couldNotSyncActivation"),
                    );
                    return;
                }

                if (!(await requireLiveIdentityContext(
                    boundCtx,
                    (message) => setSyncMessage(boundCtx, message),
                    response.changed ? ACCOUNT_CHANGED_AFTER_SAVE : ACCOUNT_CHANGED_NO_MUTATION,
                ))) {
                    return;
                }

                if (!isServerMetadataConsistent(result, response)) {
                    await activateIfValid(boundCtx, result);
                    setSyncMessage(
                        boundCtx,
                        t("membership.theVerifiedLicenseWasSavedButTheServerStatus"),
                    );
                    return;
                }

                await activateIfValid(boundCtx, result);

                let successMessage = "";
                if (response.changed) {
                    successMessage = t("membership.membershipStatusUpdatedFromTheServer");
                } else {
                    successMessage = t("membership.membershipIsUpToDate");
                }

                if (registrationWarning) {
                    successMessage += ` ${registrationWarning}`;
                }
                setSyncMessage(boundCtx, successMessage.trim());

                if (!isForegroundContextValid(boundCtx)) return;

                if (response.changed) {
                    await confirmActivationBestEffort({
                        license: response.license,
                        userId: identity.USER_ID,
                        pluginVersion: pluginManifest.version || "unknown",
                    });
                }
            } else if (response.status === "revoked") {
                if (response.clearLocalLicense) {
                    if (!(await requireLiveIdentityContext(
                        boundCtx,
                        (message) => setSyncMessage(boundCtx, message),
                        ACCOUNT_CHANGED_NO_MUTATION,
                    ))) {
                        return;
                    }
                    if (!(await isSavedShContextStillValid(ctxWithSh, localCode))) return;
                    let deleteResult: advanced.DeleteLicenseResult;
                    try {
                        deleteResult = await advanced.deleteLicense(plugin, localCode);
                    } catch {
                        setSyncMessage(
                            boundCtx,
                            t("membership.theServerRevokedTheOldLicenseButLocalRemoval"),
                        );
                        return;
                    }
                    if (deleteResult === "license_changed") {
                        setSyncMessage(
                            boundCtx,
                            t("membership.theLocalLicenseChangedAfterTheServerRespondedRefresh"),
                        );
                        return;
                    }
                    await revokeIfValid(boundCtx);
                    setSyncMessage(boundCtx, t("membership.anAdministratorRevokedTheMembershipTheLocalActivationWas"));
                } else {
                    setSyncMessage(boundCtx, response.message);
                }
            } else if (response.status === "expired") {
                setSyncMessage(boundCtx, response.message);
            } else if (response.status === "unmanaged") {
                setSyncMessage(boundCtx, response.message);
            }
        } catch (error) {
            if (isForegroundContextValid(ctx)) {
                if (error instanceof MembershipServiceError) {
                    syncMessage = error.message;
                } else {
                    syncMessage = t("membership.couldNotReachTheActivationServerYourLocalMembership");
                }
            }
        } finally {
            syncing = false;
            if (componentAlive && ctx.gen === operationGeneration) {
                const seq = ++identityRefreshSeq;
                void refreshLiveIdentitySnapshot(seq);
            }
        }
    }

    async function handleDeactivate(): Promise<void> {
        if (busy) return;

        const ctx = beginForegroundOperation();
        clearMessages(ctx);
        deactivating = true;

        try {
            // 本组件只负责忙碌状态和错误捕获；实际删除授权由上层 onDeactivate 执行，
            // 避免 VipSection 与上层重复删除同一份本地授权。
            await onDeactivate();
        } catch (error) {
            if (isForegroundContextValid(ctx)) {
                showMessage(t("settings.couldNotDeactivateTheLicenseTryAgain"), 3000);
            }
        } finally {
            deactivating = false;
        }
    }

    function handleKeyDown(event: KeyboardEvent): void {
        if (event.key === "Enter" && !busy && redemptionCode.trim()) {
            event.preventDefault();
            void handleRedeem();
        }
    }

    // 安全派生：避免 activated 与 activationResult 更新不同步时访问 undefined
    const activationUserInfo = $derived(
        activated && activationResult?.userInfo ? activationResult.userInfo : undefined,
    );
    const activationIsLifetime = $derived(activationUserInfo?.isLifetime === true);
    const activationDue = $derived.by(() => {
        const due = activationUserInfo?.due ?? "";
        const parsed = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(due);
        if (!parsed) return due;
        const [, year, month, day] = parsed;
        return formatDate(new Date(Number(year), Number(month) - 1, Number(day)), {
            year: "numeric", month: "long", day: "numeric",
        });
    });
    const activationRemainingDays = $derived(activationUserInfo?.remainingDays ?? 0);

    const isPermanentMember = $derived(activated && activationIsLifetime);

    $effect(() => {
        if (isPermanentMember) {
            showRenewal = false;
        }
    });

    function getRedeemButtonDisabled(): boolean {
        if (!liveUserId) return true;
        if (busy) return true;
        if (!redemptionCode.trim()) return true;
        if (isPermanentMember) return true;
        return false;
    }
</script>

{#snippet membershipPurchaseContent()}
    <div class="membership-offer-hero">
        <div class="membership-offer-heading">
            <PremiumMark size={22} />
            <h2>{activated ? t("settings.renewMembership") : t("settings.getMembership")}</h2>
        </div>
        {#if activated}
            <button class="heading-close" onclick={() => (showRenewal = false)} aria-label={t("settings.hideRenewalOptions")}>
                <SiyuanIcon name="iconClose" size={16} />
            </button>
        {/if}
        <p>
            {activated
                ? t("settings.theNewCodeAddsTimeToYour")
                : t("settings.buyAMembershipOnAfdianCopyThe")}
        </p>
        <a
            href="https://glaube-ty.top/tutorials/siyuan-homepage/vip-benefits/"
            target="_blank"
            rel="noopener noreferrer"
            class="vip-benefits-link"
        >
            {t("settings.seeAllBenefits")} <SiyuanIcon name="iconRight" size={14} />
        </a>
    </div>

    <!--
    <div class="membership-promotion-card" role="note" aria-label="双十一会员限时优惠">
        <div class="membership-promotion-copy">
            <div class="membership-promotion-heading">
                <div class="membership-promotion-title">
                    <PremiumMark size={18} />
                    <h3>双十一限时特惠</h3>
                </div>
                <strong class="membership-promotion-discount">会员全场 8 折</strong>
            </div>
            <p class="membership-promotion-time">活动时间：2026 年 11 月 9 日 — 11 月 15 日</p>
        </div>
    </div>

    -->

    <details class="membership-benefits-comparison">
        <summary>
            <span class="benefits-summary-title">
                <PremiumMark size={18} />
                {t("settings.comparePlans")}
            </span>
            <span class="benefits-summary-hint">{t("settings.expandComparison")}</span>
        </summary>
        <div class="membership-benefits-content">
            <div class="membership-benefits-table-scroll">
                <table class="membership-benefits-table">
                    <colgroup>
                        <col class="benefit-name-column" />
                        <col class="benefit-free-column" />
                        <col class="benefit-vip-column" />
                    </colgroup>
                    <thead>
                        <tr>
                            <th scope="col">{t("settings.features")}</th>
                            <th scope="col">{t("settings.free")}</th>
                            <th scope="col" class="vip-column"><PremiumMark size={14} /> {t("settings.premium")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each membershipBenefits as benefit}
                            <tr class:future-benefit={benefit.future === true}>
                                <th scope="row">{benefit.name}</th>
                                <td>
                                    <span
                                        class:available={benefit.free}
                                        class:unavailable={!benefit.free}
                                        aria-label={benefit.free ? t("settings.included") : t("settings.unavailable")}
                                    >{benefit.free ? "✓" : "×"}</span>
                                </td>
                                <td class="vip-column">
                                    <span
                                        class:available={benefit.vip}
                                        class:unavailable={!benefit.vip}
                                        aria-label={benefit.vip ? t("settings.included") : t("settings.unavailable")}
                                    >{benefit.vip ? "✓" : "×"}</span>
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    </details>

    <div class="membership-plan-grid" aria-label={t("settings.membershipPlans")}>
        <div class="membership-plan-card">
            <span class="plan-name">{t("settings.monthlyMembership")}</span>
            <strong class="plan-price">{t("settings.cny")}</strong>
            <p>{t("settings.forMonthToMonthAccess")}</p>
        </div>
        <div class="membership-plan-card">
            <span class="plan-name">{t("settings.annualMembership")}</span>
            <strong class="plan-price">{t("settings.cny2")}</strong>
            <p>{t("settings.forAYearOfAccess")}</p>
        </div>
        <div class="membership-plan-card permanent recommended">
            <span class="plan-badge">{t("settings.recommended")}</span>
            <span class="plan-name">{t("settings.lifetimeMembership")}</span>
            <strong class="plan-price">{t("settings.cny3")}</strong>
            <p>{t("settings.onePaymentForOngoingAccessAndUpdates")}</p>
        </div>
    </div>

    <div class="membership-purchase-action">
        <a
            href={AFDIAN_PRODUCT_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="membership-qr-card"
            aria-label={t("settings.scanOrClickToBuyOnAfdian")}
        >
            <img src={AFDIAN_STORE_QR_URL} alt={t("settings.afdianStoreQrCode")} />
            <span>{t("settings.scanOrClickToVisitTheStore")}</span>
        </a>
        <div class="membership-purchase-copy">
            <a
                href={AFDIAN_PRODUCT_URL}
                target="_blank"
                rel="noopener noreferrer"
                class="membership-purchase-button"
            >
                {t("settings.buyMembershipOnAfdian")} <SiyuanIcon name="iconLink" size={16} />
            </a>
            <small>{t("settings.seeAfdianForCurrentPricesAndProducts")}</small>
            <div class="membership-code-notice" role="note" aria-label={t("settings.findYourRedemptionCode")}>
                <SiyuanIcon name="iconInfo" size={20} />
                <div>
                    <strong>{t("settings.checkYourAfdianMessagesAfterPurchase")}</strong>
                    <p>{t("settings.afdianSendsTheRedemptionCodeAutomaticallyIn")}</p>
                </div>
            </div>
        </div>
    </div>

    <div class="membership-steps" aria-label={t("settings.activateMembership")}>
        <div class="membership-step"><span>①</span>{t("settings.chooseAMembershipPlanOnAfdian")}</div>
        <div class="membership-step"><span>②</span>{t("settings.copyTheCodeFromYourAfdianMessages")}</div>
        <div class="membership-step"><span>③</span>{t("settings.pasteTheCodeHereAndActivateMembership")}</div>
    </div>

    {#if liveUserName || liveUserId}
        <div class="redemption-card">
            <div class="redemption-card-heading">
                <PremiumMark size={18} />
                <div>
                    <h3>{t("settings.activateWithARedemptionCode")}</h3>
                    <p>{t("settings.theCodeBindsPermanentlyToTheSiyuan")}</p>
                    {#if activated}
                        <p>{t("settings.theNewCodeAddsTimeToYour")}</p>
                    {/if}
                </div>
            </div>
            <div class="redemption-input-row">
                <input
                    type="text"
                    class="redemption-code-input"
                    placeholder={t("settings.pasteTheRedemptionCodeFromAfdian")}
                    bind:value={redemptionCode}
                    disabled={busy}
                    onkeydown={handleKeyDown}
                />
                <button
                    class="redeem-btn"
                    onclick={handleRedeem}
                    disabled={getRedeemButtonDisabled()}
                >
                    {redeeming ? t("settings.redeeming") : t("settings.redeemAndActivate")}
                </button>
            </div>
            {#if !liveUserId}
                <p class="redeem-login-hint">{t("settings.signInToRedeemACode")}</p>
            {/if}
            {#if redeemError}
                <div class="redeem-error">{redeemError}</div>
            {/if}
            {#if redeemSuccessMessage}
                <div class="redeem-success">{redeemSuccessMessage}</div>
            {/if}
        </div>

        <div class="purchase-question">
            <h4><SiyuanIcon name="iconInfo" size={16} /> {t("settings.membershipSupport")}</h4>
            <div class="question-card">
                <div class="question-item">
                    <SiyuanIcon name="iconLink" size={20} className="icon" />
                    <div class="question-content">
                        <strong>{t("settings.email")}</strong>
                        <a href="mailto:glaube_ty@qq.com">glaube_ty@qq.com</a>
                    </div>
                </div>
                <div class="question-item">
                    <SiyuanIcon name="iconInfo" size={20} className="icon" />
                    <div class="question-content">
                        <strong>{t("settings.mainQqGroupMessageAnAdminFor")}</strong>
                        <a href={COMMUNITY_GROUP_URL} target="_blank" rel="noopener noreferrer">
                            {t("settings.siyuanPluginQqGroup")}{COMMUNITY_GROUP_NUMBER}）
                        </a>
                    </div>
                </div>
            </div>
        </div>
    {:else}
        <p class="redeem-login-hint">{t("settings.signInToViewOrRedeemAccount")}</p>
    {/if}
{/snippet}

<div class="vip-section">
    <!-- ═══ 1. 当前账号 ═══ -->
    <div class="vip-info">
        {#if liveUserName || liveUserId}
            <div class="account-field">
                <SiyuanIcon name="iconAccount" size={16} />
                <span>{t("settings.username")}</span>
                <strong>{liveUserName}</strong>
            </div>
            <div class="account-field">
                <SiyuanIcon name="iconInfo" size={16} />
                <span>{t("settings.userId")}</span>
                <strong>{liveUserId}</strong>
            </div>
            <div class="sync-status-area">
                <button
                    class="sync-status-btn"
                    onclick={activated ? handleRefreshMembershipStatus : handleRecoverExistingMembership}
                    disabled={busy}
                >
                    <SiyuanIcon name="iconRefresh" size={14} />
                    {syncing ? (activated ? t("settings.refreshingMembership") : t("settings.restoringMembership")) : (activated ? t("settings.refreshMembershipStatus") : t("settings.restoreExistingMembership"))}
                </button>
                <span class="sync-status-hint">{t("settings.thePluginChecksMembershipOfflineIfYour")}</span>
                {#if syncMessage}
                    <span class="sync-status-message">{syncMessage}</span>
                {/if}
            </div>
        {:else}
            <label for="">{t("settings.signInToViewMembership")}</label>
        {/if}
    </div>

    <!-- ═══ 2. 当前会员状态 ═══ -->
    {#if activated}
        {#if activationUserInfo}
        <div
            class="activated"
            class:activated-lifetime={activationIsLifetime}
        >
            <div class="activated-hero">
                <div class="activated-badge">
                    <PremiumMark size={14} />
                    {activationIsLifetime ? t("settings.lifetimeMembership") : t("settings.membershipActive")}
                </div>
                <h2>
                    {activationIsLifetime ? t("settings.lifetimePremiumMember") : t("settings.membershipActive2")}
                </h2>
                <p class="activated-desc">
                    {t("settings.thankYouForSupportingSiyuanHomepage")}
                </p>
                {#if activationIsLifetime}
                    <p class="activated-desc lifetime-desc">
                        {t("settings.yourLifetimeMembershipIncludesOngoingAccessTo")}
                    </p>
                {/if}
            </div>

            <div class="activated-stats">
                <div class="activated-stat">
                    <span>{t("settings.expirationDate")}</span>
                    <strong>{activationDue}</strong>
                </div>
                <div class="activated-stat">
                    <span>{t("settings.daysRemaining")}</span>
                    <strong>
                        {activationIsLifetime ? t("settings.lifetime") : activationRemainingDays}
                    </strong>
                </div>
                <div class="activated-stat">
                    <span>{t("settings.plan")}</span>
                    <strong>{activationIsLifetime ? t("settings.lifetimeMembership") : t("settings.timeLimitedMembership")}</strong>
                </div>
            </div>

            <div class="member-actions">
                <a
                    class="member-link primary"
                    href={TUTORIAL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <SiyuanIcon name="iconLink" size={15} />
                    {t("settings.readPluginGuide")}
                </a>
                <a
                    class="member-link"
                    href={MEMBER_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <SiyuanIcon name="iconLink" size={15} />
                    {t("settings.joinTheMembersQqGroup")}
                </a>
                {#if !isPermanentMember}
                    <button
                        class="member-link renewal-toggle"
                        onclick={() => (showRenewal = !showRenewal)}
                        disabled={busy}
                    >
                        <SiyuanIcon name={showRenewal ? "iconUp" : "iconAdd"} size={15} />
                        {showRenewal ? t("settings.hideRenewalOptions") : t("settings.renewMembership")}
                    </button>
                {/if}
            </div>

            <div class="member-group-card">
                <div>
                    <span>{t("settings.homepageMembersQqGroup")}</span>
                    <strong>{t("settings.groupNumber2")}{MEMBER_GROUP_NUMBER}</strong>
                </div>
                <p>{t("settings.findGuidesAnswersAndMembershipUpdatesIn")}</p>
            </div>

            <button
                class="deactivate-button"
                onclick={handleDeactivate}
                disabled={busy}
            >
                {deactivating ? t("settings.deactivating") : t("settings.deactivate")}
            </button>

            {#if showRenewal}
                <div class="purchase-redeem-section renewal-mode">
                    {@render membershipPurchaseContent()}
                </div>
            {/if}
        </div>
        {:else}
            <div class="activated-loading">
                <SiyuanIcon name="iconRefresh" size={18} />
                {t("settings.loadingMembershipStatus")}
            </div>
        {/if}
    {/if}

    <!-- ═══ 3. 开通或续费会员 ═══ -->
    {#if !activated}
    <div class="purchase-redeem-section">
        {@render membershipPurchaseContent()}
    </div>
    {/if}

</div>
