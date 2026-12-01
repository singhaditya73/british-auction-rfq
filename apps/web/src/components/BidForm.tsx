import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  placeBidSchema,
  type PlaceBidInput,
  type RfqDetail,
} from "@gavel/shared";
import { useForm } from "react-hook-form";
import type { UseFormRegisterReturn } from "react-hook-form";
import { api, ApiError } from "../lib/api";
import { formatMoney, formatTime } from "../lib/format";
import { cn } from "../lib/cn";
import { Field } from "./Field";
import { SupplierAvatar } from "./EmptyState";
import { useToast } from "./Toasts";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  ShieldIcon,
} from "./Icons";

const fieldKeys: Array<keyof PlaceBidInput> = [
  "supplierId",
  "freightCharges",
  "originCharges",
  "destinationCharges",
  "transitDays",
  "validityDays",
  "notes",
];

export function BidForm({ auction }: { auction: RfqDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const suppliersQuery = useQuery({
    queryKey: ["suppliers"],
    queryFn: api.listSuppliers,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const form = useForm<PlaceBidInput>({
    resolver: zodResolver(placeBidSchema),
    defaultValues: {
      supplierId: "",
      freightCharges: 0,
      originCharges: 0,
      destinationCharges: 0,
      transitDays: 2,
      validityDays: 14,
      notes: "",
    },
  });

  const mutation = useMutation({
    mutationFn: (values: PlaceBidInput) => api.placeBid(auction.id, values),
    onSuccess: (result, values) => {
      void queryClient.invalidateQueries({ queryKey: ["auction", auction.id] });
      void queryClient.invalidateQueries({ queryKey: ["auctions"] });

      if (result.extension.extended) {
        const addedMinutes = Math.round(
          (new Date(result.extension.toCloseAt).getTime() -
            new Date(result.extension.fromCloseAt).getTime()) /
            60_000,
        );
        toast.push({
          tone: "warning",
          title: `Close time moved to ${formatTime(result.extension.toCloseAt)}`,
          description: `A trigger fired, adding ${addedMinutes} minute${addedMinutes === 1 ? "" : "s"}. You are now L${result.supplierRank}.`,
        });
      } else if (result.extension.cappedByForcedClose) {
        toast.push({
          tone: "info",
          title: "Quote recorded at the forced ceiling",
          description:
            "The trigger matched, but the auction is already at its forced close — no time can be added.",
        });
      } else {
        toast.push({
          tone: "success",
          title:
            result.supplierRank === 1
              ? "Quote submitted — you lead the auction"
              : `Quote submitted — you are now L${result.supplierRank}`,
          description: `${formatMoney(result.bid.totalCharges, auction.currency)} landed total.`,
        });
      }

      form.reset({
        supplierId: values.supplierId,
        freightCharges: 0,
        originCharges: 0,
        destinationCharges: 0,
        transitDays: values.transitDays,
        validityDays: values.validityDays,
        notes: "",
      });
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.details && typeof error.details === "object") {
          for (const [key, message] of Object.entries(
            error.details as Record<string, unknown>,
          )) {
            if (
              fieldKeys.includes(key as keyof PlaceBidInput) &&
              typeof message === "string"
            ) {
              form.setError(key as keyof PlaceBidInput, { message });
            }
          }
        }
        form.setError("root", { message: error.message });
      } else {
        form.setError("root", {
          message: "The quote could not be submitted. Try again.",
        });
      }
    },
  });

  const selectedSupplierId = form.watch("supplierId");
  const suppliers = suppliersQuery.data ?? [];
  const selectedSupplier = suppliers.find(
    (supplier) => supplier.id === selectedSupplierId,
  );
  const currentBest = auction.leaderboard.find(
    (entry) => entry.supplier.id === selectedSupplierId,
  );

  const freight = Number(form.watch("freightCharges")) || 0;
  const origin = Number(form.watch("originCharges")) || 0;
  const destination = Number(form.watch("destinationCharges")) || 0;
  const total = freight + origin + destination;

  if (!auction.canBid) {
    return (
      <section className="panel p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-[24px] leading-none text-ink">
            Submit a quote
          </h2>
          <span className="border border-line bg-paper px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-muted">
            Locked
          </span>
        </div>
        <div className="mt-4 border border-line bg-paper/60 px-3.5 py-3">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-ink">
            <ClockIcon className="size-3.5 text-muted" />
            {auction.bidBlockedReason ?? "Bidding has closed."}
          </p>
          <p className="mt-1.5 text-[11.5px] leading-5 text-muted">
            The final ranking is frozen.{" "}
            {auction.leaderboard[0]
              ? `${auction.leaderboard[0].supplier.name} finished L1 at ${formatMoney(
                  auction.leaderboard[0].totalCharges,
                  auction.currency,
                )}.`
              : "No quotes were received."}
          </p>
        </div>
        <p className="mt-3 flex items-start gap-2 text-[10.5px] leading-4 text-muted">
          <ShieldIcon className="mt-0.5 size-3.5 shrink-0 text-moss" />
          The server rejects bids after the forced close, regardless of the
          client clock.
        </p>
      </section>
    );
  }

  return (
    <section className="panel" aria-label="Submit a quote">
      <div className="flex items-end justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-serif text-[24px] leading-none text-ink">
            Submit a quote
          </h2>
          <p className="mt-1.5 text-[11px] text-muted">
            Landed price, in {auction.currency}.
          </p>
        </div>
        {auction.isInTriggerWindow && (
          <span className="inline-flex items-center gap-1.5 border border-[#e5cfaa] bg-amber-soft px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.07em] text-amber">
            <span className="status-dot live-ping" />
            Window live
          </span>
        )}
      </div>

      <form
        onSubmit={form.handleSubmit((values) => {
          form.clearErrors("root");
          mutation.mutate(values);
        })}
        className="p-5"
        noValidate
      >
        <fieldset>
          <legend className="field-label">Bidding as</legend>
          {suppliersQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="skeleton h-[52px]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {suppliers.map((supplier) => {
                const best = auction.leaderboard.find(
                  (entry) => entry.supplier.id === supplier.id,
                );
                const checked = selectedSupplierId === supplier.id;
                return (
                  <label
                    key={supplier.id}
                    className={cn(
                      "relative flex cursor-pointer items-center gap-2 rounded-[4px] border px-2.5 py-2 transition-colors",
                      checked
                        ? "border-forest bg-[#f2f6ef] ring-1 ring-forest/10"
                        : "border-line bg-surface hover:border-line-strong",
                    )}
                  >
                    <input
                      type="radio"
                      value={supplier.id}
                      {...form.register("supplierId")}
                      className="sr-only"
                    />
                    <SupplierAvatar name={supplier.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-medium leading-4 text-ink">
                        {supplier.name}
                      </span>
                      <span className="block truncate font-mono text-[8.5px] uppercase tracking-[0.04em] text-muted">
                        {best
                          ? `L${best.rank} · ${formatMoney(best.totalCharges, auction.currency)}`
                          : "No quote yet"}
                      </span>
                    </span>
                    {checked && (
                      <CheckIcon className="size-3.5 shrink-0 text-forest" />
                    )}
                  </label>
                );
              })}
            </div>
          )}
          {form.formState.errors.supplierId && (
            <p className="field-error" role="alert">
              <AlertIcon className="mt-px size-3 shrink-0" />
              {form.formState.errors.supplierId.message}
            </p>
          )}
        </fieldset>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Field
            label="Freight"
            htmlFor="freight-charges"
            error={form.formState.errors.freightCharges?.message}
          >
            <MoneyInput
              id="freight-charges"
              registration={form.register("freightCharges", {
                valueAsNumber: true,
              })}
              invalid={Boolean(form.formState.errors.freightCharges)}
            />
          </Field>
          <Field
            label="Origin"
            htmlFor="origin-charges"
            error={form.formState.errors.originCharges?.message}
          >
            <MoneyInput
              id="origin-charges"
              registration={form.register("originCharges", {
                valueAsNumber: true,
              })}
              invalid={Boolean(form.formState.errors.originCharges)}
            />
          </Field>
          <Field
            label="Dest."
            htmlFor="destination-charges"
            error={form.formState.errors.destinationCharges?.message}
          >
            <MoneyInput
              id="destination-charges"
              registration={form.register("destinationCharges", {
                valueAsNumber: true,
              })}
              invalid={Boolean(form.formState.errors.destinationCharges)}
            />
          </Field>
        </div>

        <div className="mt-3 flex items-center justify-between border-y border-line bg-paper/50 px-3 py-2.5">
          <span className="text-[11px] font-medium text-ink-soft">
            Landed total
          </span>
          <span className="mono text-[18px] font-medium tracking-[-0.02em] text-ink">
            {formatMoney(total, auction.currency)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field
            label="Transit"
            htmlFor="transit-days"
            error={form.formState.errors.transitDays?.message}
          >
            <div className="relative">
              <input
                id="transit-days"
                type="number"
                min={1}
                max={60}
                className="input pr-11 text-right mono"
                {...form.register("transitDays", { valueAsNumber: true })}
                onFocus={(event) => event.currentTarget.select()}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted">
                days
              </span>
            </div>
          </Field>
          <Field
            label="Validity"
            htmlFor="validity-days"
            error={form.formState.errors.validityDays?.message}
          >
            <div className="relative">
              <input
                id="validity-days"
                type="number"
                min={1}
                max={365}
                className="input pr-11 text-right mono"
                {...form.register("validityDays", { valueAsNumber: true })}
                onFocus={(event) => event.currentTarget.select()}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted">
                days
              </span>
            </div>
          </Field>
        </div>

        <Field
          label="Notes"
          htmlFor="bid-notes"
          optional
          error={form.formState.errors.notes?.message}
          className="mt-3"
        >
          <textarea
            id="bid-notes"
            rows={2}
            placeholder="Equipment, inclusions, conditions…"
            className="input resize-none text-[12px]"
            {...form.register("notes")}
          />
        </Field>

        {selectedSupplier && (
          <div className="mt-3 border border-line bg-paper/35 px-3 py-2.5 text-[10.5px] leading-4 text-muted">
            {currentBest ? (
              <>
                <span className="font-medium text-ink-soft">
                  {selectedSupplier.name} currently sits L{currentBest.rank} at{" "}
                  {formatMoney(currentBest.totalCharges, auction.currency)}.
                </span>{" "}
                Your next quote must be strictly lower.
              </>
            ) : (
              <>
                <span className="font-medium text-ink-soft">
                  {selectedSupplier.name} has not quoted yet.
                </span>{" "}
                Any positive landed total will enter the ranking.
              </>
            )}
          </div>
        )}

        {form.formState.errors.root?.message && (
          <div
            className="mt-3 flex items-start gap-2 border border-[#e8cbc4] bg-rust-soft/70 px-3 py-2.5 text-[11.5px] leading-4 text-rust"
            role="alert"
          >
            <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
            <span>{form.formState.errors.root.message}</span>
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary mt-4 w-full py-2.5"
          disabled={mutation.isPending || suppliers.length === 0}
        >
          {mutation.isPending ? "Submitting quote…" : "Submit quote"}
          {!mutation.isPending && <ArrowRightIcon className="size-3.5" />}
        </button>

        <p className="mt-3 text-center text-[9.5px] leading-4 text-muted">
          Submitted at server time. A late bid is rejected; a valid trigger may
          extend the close.
        </p>
      </form>
    </section>
  );
}

function MoneyInput({
  id,
  registration,
  invalid,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  invalid: boolean;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted">
        ₹
      </span>
      <input
        id={id}
        type="number"
        min={0}
        step={1}
        className={cn(
          "input pl-6 text-right mono text-[12.5px]",
          invalid && "border-rust/60",
        )}
        {...registration}
        onFocus={(event) => event.currentTarget.select()}
      />
    </div>
  );
}
