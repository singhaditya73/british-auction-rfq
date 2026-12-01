const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const dateTimeShortFormatter = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "2-digit",
  month: "long",
});

export function formatMoney(
  amount: number,
  currency = "INR",
  maximumFractionDigits = 0,
): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits,
  }).format(amount);
}

export function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

export function formatDateTimeShort(value: string): string {
  return dateTimeShortFormatter.format(new Date(value));
}

export function formatTime(value: string): string {
  return timeFormatter.format(new Date(value));
}

export function formatDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00`));
}

export function formatDay(value: string): string {
  return dayFormatter.format(new Date(value));
}

export function formatRelative(value: string, now = Date.now()): string {
  const then = new Date(value).getTime();
  const diff = then - now;
  const absolute = Math.abs(diff);

  if (absolute < 45_000) return "just now";

  const minutes = Math.round(absolute / 60_000);
  if (minutes < 60) {
    return diff > 0 ? `in ${minutes} min` : `${minutes} min ago`;
  }

  const hours = Math.round(absolute / 3_600_000);
  if (hours < 24) {
    return diff > 0 ? `in ${hours} hr` : `${hours} hr ago`;
  }

  const days = Math.round(absolute / 86_400_000);
  if (days < 14) {
    return diff > 0 ? `in ${days} day${days === 1 ? "" : "s"}` : `${days} day${days === 1 ? "" : "s"} ago`;
  }

  return dateFormatter.format(new Date(value));
}

export function formatCountdown(milliseconds: number): string {
  if (milliseconds <= 0) return "00:00";
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const supplierTones = [
  { background: "#e7ece2", color: "#35543f" },
  { background: "#f1e7d6", color: "#7a5426" },
  { background: "#e6ebee", color: "#395867" },
  { background: "#eee4e0", color: "#7d4133" },
  { background: "#e9e7ef", color: "#4e4a68" },
  { background: "#e4ede9", color: "#2e5a4c" },
] as const;

export function supplierTone(name: string): { background: string; color: string } {
  let hash = 0;
  for (const character of name) {
    hash = (hash * 31 + character.charCodeAt(0)) % 997;
  }
  return supplierTones[hash % supplierTones.length] ?? supplierTones[0]!;
}

export function toLocalDateTimeInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toLocalDateInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localDateTimeToIso(value: string): string {
  return new Date(value).toISOString();
}

export function timeZoneName(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ");
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
