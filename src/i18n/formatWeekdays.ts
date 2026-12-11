import type { I18n } from "./createI18n";

export function formatWeekdays(formatDate: I18n["date"], weekStartsOn: number): string[] {
    return Array.from({ length: 7 }, (_, index) => {
        const weekday = (weekStartsOn + index) % 7;
        return formatDate(new Date(2024, 11, weekday + 1), { weekday: "short" });
    });
}
