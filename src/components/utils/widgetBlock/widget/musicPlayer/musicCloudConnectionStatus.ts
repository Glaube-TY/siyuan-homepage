import { getHostI18n } from "@/i18n/pluginI18n";
import type { SubsonicEndpointState } from "./subsonic/subsonicEndpointManager";

export interface MusicCloudConnectionStatus {
    activeLabel: string;
    localStatus: string;
    remoteStatus: string;
    serverSummary: string;
    checkedAt: number;
}

const listeners = new Set<(status: MusicCloudConnectionStatus | null) => void>();
let currentStatus: MusicCloudConnectionStatus | null = null;

function formatHealth(state: SubsonicEndpointState, kind: "local" | "remote"): string {
    const health = state[kind];
    if (!health.configured) return getHostI18n().t("widget.media.notConfigured");
    if (health.status === "online") return getHostI18n().t("widget.media.online", { value1: String(health.latencyMs !== undefined ? ` · ${health.latencyMs} ms` : "") });
    if (health.status === "auth_error") return getHostI18n().t("widget.media.authenticationFailed");
    if (health.status === "testing") return getHostI18n().t("widget.media.testing");
    if (health.status === "idle") return getHostI18n().t("widget.media.untested");
    return health.safeError || getHostI18n().t("widget.media.offline");
}

export function publishMusicCloudConnectionStatus(status: MusicCloudConnectionStatus): void {
    currentStatus = { ...status };
    for (const listener of listeners) listener({ ...currentStatus });
}

export function publishMusicCloudEndpointState(state: SubsonicEndpointState): void {
    const activeHealth = state.activeKind ? state[state.activeKind] : null;
    const info = state.serverInfo;
    const serverSummary = [
        activeHealth?.serverType || info?.type || "Subsonic",
        activeHealth?.serverVersion || info?.serverVersion || "",
        `API ${info?.apiVersion || "未知"}`,
    ].filter(Boolean).join(" ");
    publishMusicCloudConnectionStatus({
        activeLabel: state.activeKind === "local" ? getHostI18n().t("widget.media.localAddress") : state.activeKind === "remote" ? getHostI18n().t("widget.media.remoteAddress") : getHostI18n().t("widget.media.disconnected"),
        localStatus: formatHealth(state, "local"),
        remoteStatus: formatHealth(state, "remote"),
        serverSummary,
        checkedAt: Date.now(),
    });
}

export function subscribeMusicCloudConnectionStatus(
    listener: (status: MusicCloudConnectionStatus | null) => void,
): () => void {
    listeners.add(listener);
    listener(currentStatus ? { ...currentStatus } : null);
    return () => listeners.delete(listener);
}
