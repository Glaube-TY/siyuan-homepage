export interface MessageParams {
    "settings.search.empty": { query: string | number };
    "widget.latestDocs.open": { title: string | number };
    "widget.latestDocs.settings.count": { count: number };
    "widget.latestDocs.settings.loading": { title: string | number };
    "widget.latestDocs.time.closedAt": { time: string | number };
    "widget.latestDocs.time.openAt": { time: string | number };
    "widget.latestDocs.time.updated": { time: string | number };
    "widget.latestDocs.time.viewedAt": { time: string | number };
    "widget.latestDocs.today": { time: string | number };
}
