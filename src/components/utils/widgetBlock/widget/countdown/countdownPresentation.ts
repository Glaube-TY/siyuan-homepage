import type { StaticMessageKey } from "@/i18n/createI18n";
import type { CountdownEventKind, CountdownPriority } from "./countdownTypes";

export const countdownKindKeys = {
  birthday: "workspaces.countdown.countdownKindKeys.birthday",
  anniversary: "workspaces.countdown.countdownKindKeys.anniversary",
  deadline: "workspaces.countdown.countdownKindKeys.deadline",
  expiration: "workspaces.countdown.countdownKindKeys.expiration",
  milestone: "workspaces.countdown.countdownKindKeys.milestone",
  subscription: "workspaces.countdown.countdownKindKeys.subscription",
  custom: "workspaces.countdown.countdownKindKeys.custom",
} as const satisfies Record<CountdownEventKind, StaticMessageKey>;

export const countdownPriorityKeys = {
  high: "workspaces.countdown.countdownPriorityKeys.high",
  normal: "workspaces.countdown.countdownPriorityKeys.normal",
  low: "workspaces.countdown.countdownPriorityKeys.low",
} as const satisfies Record<CountdownPriority, StaticMessageKey>;
