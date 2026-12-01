import type { TriggerType } from "@gavel/shared";

export function formatMoney(amount: number, currency = "INR"): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function describeTrigger(trigger: TriggerType): string {
  switch (trigger) {
    case "BID_RECEIVED":
      return "a bid landed inside the trigger window";
    case "ANY_RANK_CHANGE":
      return "the supplier ranking changed";
    case "L1_RANK_CHANGE":
      return "L1 changed hands";
  }
}

export function describeTriggers(triggers: TriggerType[]): string {
  const descriptions = triggers.map(describeTrigger);
  if (descriptions.length <= 1) return descriptions[0] ?? "";
  return `${descriptions.slice(0, -1).join(", ")} and ${descriptions.at(-1)}`;
}

export function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}
