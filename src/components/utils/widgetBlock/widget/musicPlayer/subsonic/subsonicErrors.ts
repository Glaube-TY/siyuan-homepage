import { getHostI18n } from "@/i18n/pluginI18n";
export type SubsonicErrorCategory =
    | "invalid_config" | "local_unreachable" | "remote_unreachable"
    | "auth_failed" | "token_auth_unsupported" | "api_version_unsupported"
    | "server_response_invalid" | "permission_denied" | "resource_not_found"
    | "network_timeout" | "network_error" | "server_transient" | "stream_failed"
    | "server_error" | "request_aborted" | "operation_uncertain";

export class SubsonicError extends Error {
    constructor(
        public readonly category: SubsonicErrorCategory,
        message: string,
        public readonly details: { httpStatus?: number; apiCode?: number; cause?: unknown } = {},
    ) {
        super(message);
        this.name = "SubsonicError";
    }
}

export function isFailoverEligible(error: unknown): boolean {
    if (!(error instanceof SubsonicError)) return false;
    return ["network_timeout", "network_error", "server_transient", "local_unreachable", "remote_unreachable"]
        .includes(error.category);
}

export function mapSubsonicApiError(code: number | undefined, message = ""): SubsonicError {
    if (code === 40 || code === 41) return new SubsonicError("auth_failed", getHostI18n().t("widget.media.theUsernameOrPasswordIsIncorrect"), { apiCode: code });
    if (code === 20) return new SubsonicError("api_version_unsupported", getHostI18n().t("widget.media.theServerDoesNotSupportSubsonic116"), { apiCode: code });
    if (code === 30) return new SubsonicError("api_version_unsupported", getHostI18n().t("widget.media.theServerDoesNotSupportThisClientProtocol"), { apiCode: code });
    if (code === 50) return new SubsonicError("permission_denied", getHostI18n().t("widget.media.thisAccountDoesNotHavePermissionToPerform"), { apiCode: code });
    if (code === 70) return new SubsonicError("resource_not_found", getHostI18n().t("widget.media.theRequestedMusicResourceCouldNotBeFound"), { apiCode: code });
    if (/token.*(not supported|unsupported)|不支持.*token/i.test(message)) {
        return new SubsonicError("token_auth_unsupported", getHostI18n().t("widget.media.theServerDoesNotSupportSecureSubsonicToken"), { apiCode: code });
    }
    return new SubsonicError("server_error", getHostI18n().t("widget.media.theNasMusicServerReturnedAnError"), { apiCode: code });
}

export function toSubsonicTransportError(error: unknown, endpointKind?: "local" | "remote"): SubsonicError {
    if (error instanceof SubsonicError) return error;
    if (error instanceof DOMException && error.name === "AbortError") {
        return new SubsonicError("request_aborted", getHostI18n().t("widget.media.requestCanceled"), { cause: error });
    }
    const message = error instanceof Error ? error.message : String(error || "");
    if (/timeout|timed out|超时/i.test(message)) {
        return new SubsonicError("network_timeout", getHostI18n().t("widget.media.theNasMusicConnectionTimedOut"), { cause: error });
    }
    return new SubsonicError(
        endpointKind === "local" ? "local_unreachable" : endpointKind === "remote" ? "remote_unreachable" : "network_error",
        endpointKind === "local" ? getHostI18n().t("widget.media.theLocalMusicEndpointIsTemporarilyUnavailable") : endpointKind === "remote" ? getHostI18n().t("widget.media.theRemoteMusicEndpointIsTemporarilyUnavailable") : getHostI18n().t("widget.media.couldNotConnectToTheNasMusicServer"),
        { cause: error },
    );
}
