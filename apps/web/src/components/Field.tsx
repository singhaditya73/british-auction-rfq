import type { ReactNode } from "react";
import { AlertIcon } from "./Icons";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="field-label">
        <label htmlFor={htmlFor} className="cursor-pointer">
          {label}
          {optional && (
            <span className="ml-1.5 font-normal text-muted">optional</span>
          )}
        </label>
      </div>
      {children}
      {error ? (
        <p className="field-error" role="alert">
          <AlertIcon className="mt-px size-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormSection({
  index,
  title,
  description,
  children,
}: {
  index: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10">
      <div>
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[10px] tracking-[0.12em] text-amber">
            {index}
          </span>
          <h2 className="font-serif text-[24px] leading-none tracking-[-0.01em] text-ink">
            {title}
          </h2>
        </div>
        <p className="mt-2.5 max-w-[220px] text-[12px] leading-[1.55] text-muted">
          {description}
        </p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
