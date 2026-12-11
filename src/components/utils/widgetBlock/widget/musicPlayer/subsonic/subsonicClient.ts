import { getHostI18n } from "@/i18n/pluginI18n";
import { SubsonicError, toSubsonicTransportError } from "./subsonicErrors";
import { fetchSubsonicFrontend } from "./subsonicFrontendRequest";
import { parseSubsonicEnvelope } from "./subsonicResponse";
import type { SubsonicEndpointKind, SubsonicEndpointName, SubsonicEnvelope, SubsonicRequestOptions } from "./subsonicTypes";
import { buildSubsonicUrl } from "./subsonicUrl";

export type SubsonicProxy = (
    url: string, method?: string, payload?: any, headers?: any[], timeout?: number,
    contentType?: string, payloadEncoding?: string, responseEncoding?: string,
) => Promise<IResForwardProxy>;

export class SubsonicClient {
    constructor(
        private readonly credentials: { username: string; password: string },
        private readonly proxy?: SubsonicProxy,
    ) {}

    buildUrl(baseUrl: string, endpoint: SubsonicEndpointName, params: Record<string, any> = {}): string {
        return buildSubsonicUrl(baseUrl, endpoint, params, this.credentials);
    }

    async request(
        baseUrl: string,
        endpointKind: SubsonicEndpointKind,
        endpoint: SubsonicEndpointName,
        params: Record<string, any> = {},
        options: SubsonicRequestOptions = {},
    ): Promise<SubsonicEnvelope> {
        if (options.signal?.aborted) throw new SubsonicError("request_aborted", getHostI18n().t("widget.media.requestCanceled") );
        const url = this.buildUrl(baseUrl, endpoint, params);
        try {
            const timeoutMs = options.timeoutMs ?? 7000;
            const response = this.proxy
                ? await this.proxy(url, "GET", {}, [], timeoutMs, "application/json", undefined, "text")
                : endpointKind === "local"
                    ? await fetchSubsonicFrontend(url, timeoutMs, "text", options.signal)
                    : await (await import("../../../../../../api")).forwardProxyChecked(
                        url, "GET", {}, [], timeoutMs, "application/json", undefined, "text", false,
                    );
            if (options.signal?.aborted) throw new SubsonicError("request_aborted", getHostI18n().t("widget.media.requestCanceled") );
            if (response.status < 200 || response.status >= 300) {
                if (response.status === 401) throw new SubsonicError("auth_failed", getHostI18n().t("widget.media.theUsernameOrPasswordIsIncorrect"), { httpStatus: response.status });
                if (response.status === 403) throw new SubsonicError("permission_denied", getHostI18n().t("widget.media.thisAccountDoesNotHavePermissionToPerform"), { httpStatus: response.status });
                if (response.status === 404) throw new SubsonicError("resource_not_found", getHostI18n().t("widget.media.theRequestedMusicResourceCouldNotBeFound"), { httpStatus: response.status });
                if ([502, 503, 504].includes(response.status)) {
                    throw new SubsonicError("server_transient", getHostI18n().t("widget.media.theNasMusicServerIsTemporarilyUnavailable"), { httpStatus: response.status });
                }
                throw new SubsonicError("server_error", getHostI18n().t("widget.media.theNasMusicServerReturnedAnUnexpectedStatus"), { httpStatus: response.status });
            }
            return parseSubsonicEnvelope(response.body);
        } catch (error) {
            throw toSubsonicTransportError(error, endpointKind);
        }
    }
}
