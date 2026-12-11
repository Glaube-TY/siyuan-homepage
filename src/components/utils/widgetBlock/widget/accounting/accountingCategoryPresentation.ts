import type { I18n, StaticMessageKey } from "@/i18n/createI18n";
import { findCategoryByKey, type CategoryItem } from "./accountingCategoryConfig";

const seedCategoryKeys: Readonly<Partial<Record<string, StaticMessageKey>>> = {
    catering: "workspaces.money.seedCategory.catering",
    shopping: "workspaces.money.seedCategory.shopping",
    daily: "workspaces.money.seedCategory.daily",
    travel: "workspaces.money.seedCategory.travel",
    study: "workspaces.money.seedCategory.study",
    housing: "workspaces.money.seedCategory.housing",
    entertainment: "workspaces.money.seedCategory.entertainment",
    gift: "workspaces.money.seedCategory.gift",
    sports: "workspaces.money.seedCategory.sports",
    other: "workspaces.money.seedCategory.miscellaneous",
    salary: "workspaces.money.seedCategory.salary",
    bonus: "workspaces.money.seedCategory.bonus",
    parttime: "workspaces.money.seedCategory.parttime",
    reimbursement: "workspaces.money.seedCategory.reimbursement",
    investment: "workspaces.money.seedCategory.investment",
};

export function accountingCategoryLabel(translate: I18n["t"], direction: "expense" | "income" | "transfer", category: Pick<CategoryItem, "key" | "label">): string {
    const seed = findCategoryByKey(direction, category.key);
    const key = Object.prototype.hasOwnProperty.call(seedCategoryKeys, category.key) ? seedCategoryKeys[category.key] : undefined;
    return key && seed?.label === category.label ? translate(key) : category.label;
}
