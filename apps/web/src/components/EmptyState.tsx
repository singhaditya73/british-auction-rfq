import { supplierTone } from "../lib/format";
import { cn } from "../lib/cn";
import { GavelIcon } from "./Icons";
import type { ReactNode } from "react";

export function SupplierAvatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const tone = supplierTone(name);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <span
      className={cn(
        "supplier-avatar",
        size === "sm" && "size-6 text-[9px]",
        size === "lg" && "size-10 text-[12px]",
        className,
      )}
      style={{ backgroundColor: tone.background, color: tone.color }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-line-strong bg-surface/45 px-6 py-16 text-center">
      <span className="mb-5 flex size-11 items-center justify-center rounded-full border border-line bg-paper text-muted">
        <GavelIcon className="size-5" />
      </span>
      <h3 className="font-serif text-[24px] leading-tight text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[360px] text-[12.5px] leading-5 text-muted">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
