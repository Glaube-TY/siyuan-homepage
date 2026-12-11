import type { I18n, StaticMessageKey } from "@/i18n/createI18n";

const widgetTitleKeys = new Map<string, StaticMessageKey>([
    ["latest-docs", "widget.latestDocs.title"],
    ["heatmap", "widget.heatmap.title"],
    ["favorites", "widget.favorites.title"],
    ["recent-journals", "widget.recentJournals.title"],
    ["TaskMan", "widget.taskMan.title"],
    ["countdown", "widget.countdown.title"],
    ["weather", "widget.weather.title"],
    ["HOT", "widget.hot.title"],
    ["custom-text", "widget.customText.title"],
    ["custom-web", "widget.customWeb.title"],
    ["custom-protyle", "widget.customProtyle.title"],
    ["timedate", "widget.timedate.title"],
    ["focus", "widget.focus.title"],
    ["sql", "widget.sql.title"],
    ["TaskManPlus", "widget.taskManPlus.title"],
    ["quick-notes", "widget.quickNotes.title"],
    ["dailyQuote", "widget.dailyQuote.title"],
    ["visualChart", "widget.visualChart.title"],
    ["globalCalendar", "widget.globalCalendar.title"],
    ["habitTracker", "widget.habitTracker.title"],
    ["musicPlayer", "widget.musicPlayer.title"],
    ["stikynot", "widget.stikynot.title"],
    ["News", "widget.news.title"],
    ["childDocs", "widget.childDocs.title"],
    ["constellation", "widget.constellation.title"],
    ["historyDays", "widget.historyDays.title"],
    ["statisticalCard", "widget.statisticalCard.title"],
    ["almanac", "widget.almanac.title"],
    ["PicCaro", "widget.picCaro.title"],
    ["CYBMOK", "widget.cybMok.title"],
    ["countdownTimer", "widget.countdownTimer.title"],
    ["conditionDocs", "widget.conditionDocs.title"],
    ["fixedAssets", "widget.fixedAssets.title"],
    ["reviewDocs", "widget.reviewDocs.title"],
    ["enhancedDiary", "widget.enhancedDiary.title"],
    ["accounting", "widget.accounting.title"],
    ["notebrain", "widget.notebrain.title"],
]);

export function getWidgetDisplayName(type: string, t: I18n["t"]): string | undefined {
    const key = widgetTitleKeys.get(type);
    return key && t(key);
}
