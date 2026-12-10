export function validateHttpWebviewUrl(url: string): string {
    try {
        const parsed = new URL(url);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") return url;
    } catch {
        return "about:blank";
    }
    return "about:blank";
}

export function resolveClassicWebAddress(input: string, normalized: string) {
    const url = validateHttpWebviewUrl(normalized);
    if (url !== "about:blank") return { url, status: "ready" } as const;
    return { url, status: input.trim() ? "invalid" : "empty" } as const;
}
