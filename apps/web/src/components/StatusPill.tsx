import type { AuctionStatus } from "@gavel/shared";
import { AUCTION_STATUS_LABELS } from "@gavel/shared";
import { cn } from "../lib/cn";

const styles: Record<AuctionStatus, string> = {
  ACTIVE: "border-[#c5dbc7] bg-[#e7efe3] text-[#24583a]",
  SCHEDULED: "border-[#cfdce2] bg-[#eaf0f2] text-[#3d6072]",
  CLOSED: "border-[#ddd9cc] bg-[#efece2] text-[#686858]",
  FORCE_CLOSED: "border-[#e8cbc4] bg-[#f6e6e1] text-[#8f3728]",
};

export function StatusPill({
  status,
  className,
}: {
  status: AuctionStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 border px-2 py-[5px] font-mono text-[9.5px] font-medium uppercase leading-none tracking-[0.11em]",
        styles[status],
        className,
      )}
    >
      <span
        className={cn("status-dot", status === "ACTIVE" && "live-ping")}
        aria-hidden="true"
      />
      {AUCTION_STATUS_LABELS[status]}
    </span>
  );
}
