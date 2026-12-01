import { cn } from "../lib/cn";
import { formatCountdown } from "../lib/format";

export function Countdown({
  target,
  now,
  className,
  endedLabel = "00:00",
}: {
  target: string;
  now: number;
  className?: string;
  endedLabel?: string;
}) {
  const remaining = new Date(target).getTime() - now;
  return (
    <span className={cn("mono tabular", className)}>
      {remaining > 0 ? formatCountdown(remaining) : endedLabel}
    </span>
  );
}
