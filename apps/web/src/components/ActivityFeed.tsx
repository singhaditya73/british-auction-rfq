import type { ActivityDto, ActivityType, TriggerType } from "@gavel/shared";
import {
  TRIGGER_LABELS,
  TRIGGER_TYPES,
} from "@gavel/shared";
import { formatDay, formatRelative, formatTime } from "../lib/format";
import { useNow } from "../lib/useNow";
import { cn } from "../lib/cn";
import {
  ActivityIcon,
  AlertIcon,
  ClockIcon,
  LayersIcon,
} from "./Icons";

const typeStyles: Record<
  ActivityType,
  { wrapper: string; icon: "layers" | "activity" | "clock" | "alert" }
> = {
  RFQ_CREATED: {
    wrapper: "border-line bg-paper text-muted",
    icon: "layers",
  },
  BID_PLACED: {
    wrapper: "border-[#c5dbc7] bg-[#eef4ea] text-forest",
    icon: "activity",
  },
  AUCTION_EXTENDED: {
    wrapper: "border-[#e5cfaa] bg-amber-soft text-amber",
    icon: "clock",
  },
  EXTENSION_BLOCKED: {
    wrapper: "border-[#e8cbc4] bg-rust-soft text-rust",
    icon: "alert",
  },
};

function typeIcon(type: ActivityType) {
  switch (typeStyles[type].icon) {
    case "layers":
      return <LayersIcon className="size-3.5" />;
    case "clock":
      return <ClockIcon className="size-3.5" />;
    case "alert":
      return <AlertIcon className="size-3.5" />;
    default:
      return <ActivityIcon className="size-3.5" />;
  }
}

function readString(metadata: Record<string, unknown>, key: string): string | null {
  const value = metadata[key];
  return typeof value === "string" ? value : null;
}

function readTriggers(metadata: Record<string, unknown>): TriggerType[] {
  const value = metadata.triggerTypes;
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is TriggerType =>
    TRIGGER_TYPES.includes(entry as TriggerType),
  );
}

export function ActivityFeed({ activity }: { activity: ActivityDto[] }) {
  const now = useNow();
  let lastDate = "";

  return (
    <section className="panel" aria-label="Auction activity log">
      <div className="panel-heading">
        <div>
          <h2 className="font-serif text-[24px] leading-none text-ink">
            Auction log
          </h2>
          <p className="mt-1.5 text-[11px] text-muted">
            Every quote and extension, newest first.
          </p>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
          {activity.length} events
        </span>
      </div>

      {activity.length === 0 ? (
        <p className="px-5 py-10 text-center text-[12px] text-muted">
          No activity recorded yet.
        </p>
      ) : (
        <div>
          {activity.map((entry) => {
            const day = new Date(entry.createdAt).toDateString();
            const isNewDay = day !== lastDate;
            lastDate = day;
            const triggers = readTriggers(entry.metadata);
            const from = readString(entry.metadata, "fromCloseAt");
            const to = readString(entry.metadata, "toCloseAt");
            const extensionMinutes = entry.metadata.extensionMinutes;
            const extended = entry.metadata.extended === true;

            return (
              <div key={entry.id}>
                {isNewDay && (
                  <div className="flex items-center gap-3 border-b border-line bg-paper/55 px-4 py-2">
                    <span className="eyebrow text-[9px]">
                      {day === new Date(now).toDateString()
                        ? "Today"
                        : formatDay(entry.createdAt)}
                    </span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                )}
                <div className="flex gap-3 border-b border-line px-4 py-3.5 last:border-b-0 sm:px-5">
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[3px] border",
                      typeStyles[entry.type].wrapper,
                    )}
                    aria-hidden="true"
                  >
                    {typeIcon(entry.type)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] leading-[1.5] text-ink-soft">
                      {entry.message}
                    </p>

                    {(from || to || triggers.length > 0 || extended) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {from && to && (
                          <span className="font-mono text-[9.5px] tracking-[0.02em] text-muted">
                            {formatTime(from)} <span className="text-line-strong">→</span>{" "}
                            {formatTime(to)}
                            {typeof extensionMinutes === "number" && (
                              <span className="ml-1 text-amber">
                                +{extensionMinutes}m
                              </span>
                            )}
                          </span>
                        )}
                        {triggers.map((trigger) => (
                          <span
                            key={trigger}
                            className="border border-line bg-paper px-1.5 py-[2px] font-mono text-[8.5px] uppercase tracking-[0.05em] text-muted"
                          >
                            {TRIGGER_LABELS[trigger]}
                          </span>
                        ))}
                        {extended && (
                          <span className="border border-[#e5cfaa] bg-amber-soft px-1.5 py-[2px] font-mono text-[8.5px] uppercase tracking-[0.05em] text-amber">
                            Close extended
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 text-right text-[10px] leading-4">
                    <p className="mono text-ink-soft">
                      {formatTime(entry.createdAt)}
                    </p>
                    <p className="text-muted">
                      {formatRelative(entry.createdAt, now)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="border-t border-line bg-paper/40 px-5 py-2.5 text-[10px] text-muted">
        Server-stamped events. Extensions carry the trigger that caused them.
      </div>
    </section>
  );
}
