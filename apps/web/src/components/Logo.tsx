import { Link } from "react-router-dom";
import { GavelIcon } from "./Icons";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-2.5 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
      aria-label="Gavel home"
    >
      <span className="relative flex size-8 items-center justify-center rounded-[5px] bg-forest-deep text-cream shadow-[0_1px_0_rgba(12,42,30,0.35)]">
        <GavelIcon className="size-[17px]" />
        <span className="absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full bg-amber ring-2 ring-paper" />
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="font-serif text-[23px] leading-none tracking-[-0.01em] text-ink">
          Gavel
        </span>
        {!compact && (
          <span className="font-mono text-[9px] font-medium uppercase tracking-[0.17em] text-muted">
            RFQ
          </span>
        )}
      </span>
    </Link>
  );
}
